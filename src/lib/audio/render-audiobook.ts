import type { CharacterRole } from "@/lib/types/database";
import {
  DEFAULT_VOICE_SETTINGS,
  resolveVoiceSettings,
  type VoiceSettings,
} from "@/lib/elevenlabs/voice-settings";
import {
  applySoftLimiter,
  crossfadeJoin,
  decodeToMonoPcm,
  encodeMp3,
  normalizeClipLoudness,
  normalizeLoudness,
  pcmDurationSeconds,
  roomTone,
} from "@/lib/audio/audio-master";
import {
  CROSSFADE_SEC,
  GAP_SAME_SPEAKER_CLIP_SEC,
  ROOM_TONE_END_SEC,
  ROOM_TONE_START_SEC,
  gapSecondsBetweenBlocks,
} from "@/lib/audio/pacing";
import {
  deliveryFromSpeechTag,
  type DeliveryIntensity,
} from "@/lib/audio/delivery-from-speech-tag";

/**
 * Client-side audiobook renderer. Turns tagged lines + chapters into
 * upload-ready, per-chapter MP3 files (plus opening/closing credits), all in
 * the browser: ElevenLabs renders each clip, the Web Audio API assembles and
 * masters each chapter, and the result is a set of MP3 Blobs ready to zip.
 */

export type RenderLine = {
  id: string;
  line_order: number;
  speaker_label: string;
  spoken_text: string;
  /** Raw manuscript text (for speech-tag delivery detection). */
  line_text?: string | null;
  voice_id: string | null;
  language_code?: string | null;
  voice_settings?: VoiceSettings | null;
  role?: CharacterRole | null;
  /** Optional precomputed delivery; otherwise inferred from line_text. */
  delivery?: DeliveryIntensity;
};

export type RenderChapter = {
  title: string;
  start_line_order: number;
};

export type RenderedFile = {
  filename: string;
  title: string;
  blob: Blob;
  durationSec: number;
};

export type RenderProgress = {
  phase: "rendering" | "packaging" | "done";
  clipsDone: number;
  clipsTotal: number;
  filesDone: number;
  filesTotal: number;
  currentTitle: string;
  message: string;
};

export type RenderOptions = {
  lines: RenderLine[];
  chapters: RenderChapter[];
  narratorVoiceId: string | null;
  narratorLanguageCode?: string | null;
  narratorVoiceSettings?: VoiceSettings | null;
  openingCreditsText: string;
  closingCreditsText: string;
  concurrency?: number;
  onProgress?: (p: RenderProgress) => void;
  signal?: AbortSignal;
};

export const MAX_CLIP_CHARS = 2400;

type ClipRequest = {
  voice_id: string;
  text: string;
  language_code?: string | null;
  voice_settings?: VoiceSettings | null;
};

type SpeakerBlockPlan = {
  speakerLabel: string;
  clips: ClipRequest[];
};

type SectionPlan = {
  title: string;
  blocks: SpeakerBlockPlan[];
};

function abortError(): DOMException {
  return new DOMException("Audiobook render cancelled", "AbortError");
}

function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "section"
  );
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** Nudge voice settings from soft/intense speech-tag delivery. */
export function applyDeliveryToSettings(
  base: VoiceSettings,
  delivery: DeliveryIntensity
): VoiceSettings {
  const settings = { ...DEFAULT_VOICE_SETTINGS, ...base };
  if (delivery === "soft") {
    return {
      ...settings,
      style: clamp((settings.style ?? 0.15) - 0.1, 0, 1),
      speed: clamp((settings.speed ?? 1) * 0.95, 0.5, 2),
      stability: clamp((settings.stability ?? 0.5) + 0.15, 0, 1),
    };
  }
  if (delivery === "intense") {
    return {
      ...settings,
      style: clamp((settings.style ?? 0.15) + 0.25, 0, 1),
      speed: clamp((settings.speed ?? 1) * 1.03, 0.5, 2),
      stability: clamp((settings.stability ?? 0.5) - 0.12, 0, 1),
    };
  }
  return settings;
}

function lineDelivery(line: RenderLine): DeliveryIntensity {
  if (line.delivery) return line.delivery;
  return deliveryFromSpeechTag(line.line_text ?? undefined);
}

function lineVoiceSettings(line: RenderLine, delivery: DeliveryIntensity): VoiceSettings {
  const base = resolveVoiceSettings(line.voice_settings, line.role);
  return applyDeliveryToSettings(base, delivery);
}

/**
 * Split oversized text on paragraph → sentence → word boundaries.
 * Exported for smoke checks.
 */
export function splitTextAtCharLimit(
  text: string,
  maxChars: number = MAX_CLIP_CHARS
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const parts: string[] = [];
  let remaining = trimmed;

  while (remaining.length > maxChars) {
    const window = remaining.slice(0, maxChars);
    let cut = -1;

    const para = window.lastIndexOf("\n");
    if (para > maxChars * 0.4) cut = para;

    if (cut < 0) {
      const sentenceEnds = [...window.matchAll(/[.!?]["']?\s+/g)];
      const last = sentenceEnds[sentenceEnds.length - 1];
      if (last && last.index !== undefined && last.index > maxChars * 0.4) {
        cut = last.index + last[0].length - 1;
      }
    }

    if (cut < 0) {
      const space = window.lastIndexOf(" ");
      if (space > maxChars * 0.4) cut = space;
    }

    if (cut < 0) cut = maxChars;

    const chunk = remaining.slice(0, cut + 1).trim();
    if (chunk) parts.push(chunk);
    remaining = remaining.slice(cut + 1).trim();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

/** Split a speaker block's lines into clip requests under the TTS char limit. */
function blockToClipRequests(
  blockLines: RenderLine[],
  voiceId: string
): ClipRequest[] {
  const requests: ClipRequest[] = [];

  // Sub-groups by delivery so soft/intense lines get their own settings.
  type Sub = { delivery: DeliveryIntensity; lines: RenderLine[] };
  const subs: Sub[] = [];
  for (const line of blockLines) {
    const delivery = lineDelivery(line);
    const last = subs[subs.length - 1];
    if (last && last.delivery === delivery) last.lines.push(line);
    else subs.push({ delivery, lines: [line] });
  }

  for (const sub of subs) {
    let current: string[] = [];
    let length = 0;
    const languageCode = sub.lines[0]?.language_code ?? null;
    const voiceSettings = lineVoiceSettings(sub.lines[0]!, sub.delivery);

    const flush = () => {
      if (current.length === 0) return;
      const joined = current.join("\n");
      for (const chunk of splitTextAtCharLimit(joined, MAX_CLIP_CHARS)) {
        requests.push({
          voice_id: voiceId,
          text: chunk,
          language_code: languageCode,
          voice_settings: voiceSettings,
        });
      }
      current = [];
      length = 0;
    };

    for (const line of sub.lines) {
      const text = line.spoken_text.trim();
      if (!text) continue;

      if (text.length > MAX_CLIP_CHARS) {
        flush();
        for (const chunk of splitTextAtCharLimit(text, MAX_CLIP_CHARS)) {
          requests.push({
            voice_id: voiceId,
            text: chunk,
            language_code: languageCode,
            voice_settings: voiceSettings,
          });
        }
        continue;
      }

      const addition = text.length + (current.length > 0 ? 1 : 0);
      if (current.length > 0 && length + addition > MAX_CLIP_CHARS) flush();
      current.push(text);
      length += addition;
    }
    flush();
  }

  return requests;
}

/** Split a single narrator credit string into clip requests under the limit. */
function textToClipRequests(
  text: string,
  voiceId: string,
  languageCode?: string | null,
  voiceSettings?: VoiceSettings | null
): ClipRequest[] {
  const settings = resolveVoiceSettings(voiceSettings, "narrator");
  return splitTextAtCharLimit(text, MAX_CLIP_CHARS).map((chunk) => ({
    voice_id: voiceId,
    text: chunk,
    language_code: languageCode,
    voice_settings: settings,
  }));
}

/** Group a chapter's lines into consecutive same-speaker blocks of clips. */
function chapterToBlocks(chapterLines: RenderLine[]): SpeakerBlockPlan[] {
  const blocks: SpeakerBlockPlan[] = [];
  let i = 0;
  while (i < chapterLines.length) {
    const speaker = chapterLines[i]!.speaker_label;
    const voiceId = chapterLines[i]!.voice_id;
    let j = i + 1;
    while (
      j < chapterLines.length &&
      chapterLines[j]!.speaker_label === speaker
    ) {
      j++;
    }
    const group = chapterLines.slice(i, j);
    i = j;
    if (!voiceId) continue; // uncast speaker — skip (surfaced as a warning pre-render)
    const clips = blockToClipRequests(group, voiceId);
    if (clips.length > 0) blocks.push({ speakerLabel: speaker, clips });
  }
  return blocks;
}

/** Flatten a section's blocks into an ordered clip list, tracking block spans. */
function flattenBlocks(blocks: SpeakerBlockPlan[]): {
  flatRequests: ClipRequest[];
  blockRanges: Array<[number, number]>;
  blockSpeakers: string[];
} {
  const flatRequests: ClipRequest[] = [];
  const blockRanges: Array<[number, number]> = [];
  const blockSpeakers: string[] = [];
  for (const block of blocks) {
    const start = flatRequests.length;
    flatRequests.push(...block.clips);
    blockRanges.push([start, flatRequests.length]);
    blockSpeakers.push(block.speakerLabel);
  }
  return { flatRequests, blockRanges, blockSpeakers };
}

/**
 * Assemble decoded clip PCM: per-clip loudness → crossfaded room-tone gaps →
 * one continuous buffer ready for chapter master.
 */
function assembleSectionPcm(
  clipPcms: Float32Array[],
  blockRanges: Array<[number, number]>,
  blockSpeakers: string[]
): Float32Array {
  const normalized = clipPcms.map((pcm) => {
    const copy = pcm.slice();
    if (copy.length > 0) normalizeClipLoudness(copy);
    return copy;
  });

  const pieces: Float32Array[] = [roomTone(ROOM_TONE_START_SEC)];

  for (let b = 0; b < blockRanges.length; b++) {
    const [start, end] = blockRanges[b]!;
    const blockClips: Float32Array[] = [];
    for (let k = start; k < end; k++) {
      const pcm = normalized[k];
      if (!pcm || pcm.length === 0) continue;
      if (blockClips.length > 0) {
        blockClips.push(roomTone(GAP_SAME_SPEAKER_CLIP_SEC));
      }
      blockClips.push(pcm);
    }
    if (blockClips.length > 0) {
      pieces.push(crossfadeJoin(blockClips, CROSSFADE_SEC));
    }

    if (b < blockRanges.length - 1) {
      const gap = gapSecondsBetweenBlocks(
        blockSpeakers[b]!,
        blockSpeakers[b + 1]!
      );
      pieces.push(roomTone(gap));
    }
  }

  pieces.push(roomTone(ROOM_TONE_END_SEC));
  return crossfadeJoin(pieces, CROSSFADE_SEC);
}

function masterSectionPcm(pcm: Float32Array): Float32Array {
  normalizeLoudness(pcm);
  applySoftLimiter(pcm);
  return pcm;
}

/** Build the full ordered list of sections: opening credits, chapters, closing. */
function buildSectionPlans(options: RenderOptions): SectionPlan[] {
  const {
    lines,
    chapters,
    narratorVoiceId,
    narratorLanguageCode,
    narratorVoiceSettings,
    openingCreditsText,
    closingCreditsText,
  } = options;

  const sorted = [...lines].sort((a, b) => a.line_order - b.line_order);
  const sortedChapters = [...chapters].sort(
    (a, b) => a.start_line_order - b.start_line_order
  );

  const plans: SectionPlan[] = [];

  if (narratorVoiceId && openingCreditsText.trim()) {
    plans.push({
      title: "Opening Credits",
      blocks: [
        {
          speakerLabel: "Narrator",
          clips: textToClipRequests(
            openingCreditsText,
            narratorVoiceId,
            narratorLanguageCode,
            narratorVoiceSettings
          ),
        },
      ],
    });
  }

  if (sortedChapters.length === 0) {
    plans.push({ title: "Audiobook", blocks: chapterToBlocks(sorted) });
  } else {
    for (let c = 0; c < sortedChapters.length; c++) {
      const start = sortedChapters[c]!.start_line_order;
      const end =
        sortedChapters[c + 1]?.start_line_order ?? Number.MAX_SAFE_INTEGER;
      const chapterLines = sorted.filter(
        (l) => l.line_order >= start && l.line_order < end
      );
      plans.push({
        title: sortedChapters[c]!.title,
        blocks: chapterToBlocks(chapterLines),
      });
    }
  }

  if (narratorVoiceId && closingCreditsText.trim()) {
    plans.push({
      title: "Closing Credits",
      blocks: [
        {
          speakerLabel: "Narrator",
          clips: textToClipRequests(
            closingCreditsText,
            narratorVoiceId,
            narratorLanguageCode,
            narratorVoiceSettings
          ),
        },
      ],
    });
  }

  return plans.filter((p) => p.blocks.some((b) => b.clips.length > 0));
}

async function fetchClipPcm(
  request: ClipRequest,
  signal?: AbortSignal
): Promise<Float32Array> {
  const res = await fetch("/api/voices/render-clip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      voice_id: request.voice_id,
      text: request.text,
      language_code: request.language_code ?? undefined,
      voice_settings: request.voice_settings ?? undefined,
    }),
    signal,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Clip render failed (${res.status})`);
  }
  const buffer = await res.arrayBuffer();
  return decodeToMonoPcm(buffer);
}

/** Render a flat list of clip requests with bounded concurrency, preserving order. */
async function renderClipsConcurrent(
  requests: ClipRequest[],
  concurrency: number,
  onOneDone: () => void,
  signal?: AbortSignal
): Promise<Float32Array[]> {
  const results = new Array<Float32Array>(requests.length);
  let next = 0;

  async function worker() {
    for (;;) {
      if (signal?.aborted) throw abortError();
      const index = next++;
      if (index >= requests.length) return;
      results[index] = await fetchClipPcm(requests[index]!, signal);
      onOneDone();
    }
  }

  const poolSize = Math.max(1, Math.min(concurrency, requests.length));
  await Promise.all(Array.from({ length: poolSize }, () => worker()));
  return results;
}

/**
 * Render an entire audiobook to per-chapter MP3 Blobs in the browser.
 * Sections are rendered one at a time to keep memory bounded; within a section,
 * clips render with limited concurrency.
 */
export async function renderAudiobook(
  options: RenderOptions
): Promise<RenderedFile[]> {
  const { onProgress, signal, concurrency = 3 } = options;
  const plans = buildSectionPlans(options);

  const clipsTotal = plans.reduce(
    (sum, plan) => sum + plan.blocks.reduce((s, b) => s + b.clips.length, 0),
    0
  );
  const filesTotal = plans.length;
  const padWidth = Math.max(2, String(filesTotal).length);

  let clipsDone = 0;
  const files: RenderedFile[] = [];

  const report = (
    phase: RenderProgress["phase"],
    currentTitle: string,
    message: string
  ) => {
    onProgress?.({
      phase,
      clipsDone,
      clipsTotal,
      filesDone: files.length,
      filesTotal,
      currentTitle,
      message,
    });
  };

  report("rendering", plans[0]?.title ?? "", "Starting…");

  for (let s = 0; s < plans.length; s++) {
    if (signal?.aborted) throw abortError();
    const plan = plans[s]!;

    const { flatRequests, blockRanges, blockSpeakers } = flattenBlocks(
      plan.blocks
    );

    report("rendering", plan.title, `Rendering “${plan.title}” voices…`);

    const clipPcms = await renderClipsConcurrent(
      flatRequests,
      concurrency,
      () => {
        clipsDone++;
        report("rendering", plan.title, `Rendering “${plan.title}” voices…`);
      },
      signal
    );

    const chapterPcm = masterSectionPcm(
      assembleSectionPcm(clipPcms, blockRanges, blockSpeakers)
    );
    const blob = encodeMp3(chapterPcm);

    files.push({
      filename: `${String(s + 1).padStart(padWidth, "0")}_${slugify(plan.title)}.mp3`,
      title: plan.title,
      blob,
      durationSec: pcmDurationSeconds(chapterPcm),
    });

    report("rendering", plan.title, `Finished “${plan.title}”.`);
  }

  report("done", "", "Render complete.");
  return files;
}

/**
 * Render a single chapter's lines to one mastered MP3 Blob in the browser
 * (no credits). Used for per-chapter export from the Listen page.
 */
export async function renderChapterFile(
  title: string,
  lines: RenderLine[],
  opts: {
    concurrency?: number;
    onProgress?: (clipsDone: number, clipsTotal: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<RenderedFile> {
  const ordered = [...lines].sort((a, b) => a.line_order - b.line_order);
  const blocks = chapterToBlocks(ordered);
  const { flatRequests, blockRanges, blockSpeakers } = flattenBlocks(blocks);

  if (flatRequests.length === 0) {
    throw new Error("No cast lines to render in this chapter");
  }

  let done = 0;
  const total = flatRequests.length;
  opts.onProgress?.(0, total);

  const clipPcms = await renderClipsConcurrent(
    flatRequests,
    opts.concurrency ?? 3,
    () => {
      done++;
      opts.onProgress?.(done, total);
    },
    opts.signal
  );

  const pcm = masterSectionPcm(
    assembleSectionPcm(clipPcms, blockRanges, blockSpeakers)
  );
  const blob = encodeMp3(pcm);

  return {
    filename: `${slugify(title)}.mp3`,
    title,
    blob,
    durationSec: pcmDurationSeconds(pcm),
  };
}
