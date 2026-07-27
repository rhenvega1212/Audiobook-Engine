/**
 * Smoke checks for premium audio helpers (no browser / ElevenLabs needed).
 * Run: npx tsx scripts/smoke-audio-quality.ts
 */

import {
  applySoftLimiter,
  crossfadeConcat,
  crossfadeJoin,
  normalizeClipLoudness,
  roomTone,
  silence,
  AUDIOBOOK_SAMPLE_RATE,
  CLIP_TARGET_RMS_DB,
  PEAK_CEILING_DB,
} from "../src/lib/audio/audio-master";
import {
  gapSecondsBetweenBlocks,
  GAP_AFTER_BEAT_SEC,
  GAP_SPEAKER_CHANGE_SEC,
  GAP_SAME_SPEAKER_CLIP_SEC,
} from "../src/lib/audio/pacing";
import { deliveryFromSpeechTag } from "../src/lib/audio/delivery-from-speech-tag";
import {
  applyDeliveryToSettings,
  splitTextAtCharLimit,
} from "../src/lib/audio/render-audiobook";
import {
  presetForCharacterRole,
  resolveVoiceSettings,
} from "../src/lib/elevenlabs/voice-settings";

let failed = 0;

function assert(cond: boolean, msg: string) {
  if (!cond) {
    failed++;
    console.error("FAIL:", msg);
  } else {
    console.log("ok:", msg);
  }
}

function rmsDb(pcm: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i]! * pcm[i]!;
  const rms = Math.sqrt(sum / pcm.length);
  return 20 * Math.log10(rms + 1e-12);
}

function peakAbs(pcm: Float32Array): number {
  let p = 0;
  for (let i = 0; i < pcm.length; i++) p = Math.max(p, Math.abs(pcm[i]!));
  return p;
}

// Gaps
assert(
  gapSecondsBetweenBlocks("Nikki", "Metatron") === GAP_SPEAKER_CHANGE_SEC,
  "dialogue↔dialogue gap"
);
assert(
  gapSecondsBetweenBlocks("Narrator", "Nikki") === GAP_AFTER_BEAT_SEC,
  "narrator→character gap"
);
assert(
  gapSecondsBetweenBlocks("Nikki", "Narrator") === GAP_AFTER_BEAT_SEC,
  "character→narrator gap"
);
assert(
  gapSecondsBetweenBlocks("Nikki", "Nikki") === GAP_SAME_SPEAKER_CLIP_SEC,
  "same-speaker gap"
);

// Delivery
assert(deliveryFromSpeechTag('“Hello,” she whispered.') === "soft", "soft whisper");
assert(deliveryFromSpeechTag("He shouted across the room.") === "intense", "intense shout");
assert(deliveryFromSpeechTag("She said hello.") === "neutral", "neutral said");
assert(
  deliveryFromSpeechTag("He whispered, then shouted.") === "intense",
  "intense wins over soft"
);

// Delivery settings nudge
{
  const base = { stability: 0.5, style: 0.15, speed: 1, similarity_boost: 0.75 };
  const soft = applyDeliveryToSettings(base, "soft");
  const intense = applyDeliveryToSettings(base, "intense");
  assert((soft.stability ?? 0) > (base.stability ?? 0), "soft raises stability");
  assert((soft.speed ?? 1) < 1, "soft lowers speed");
  assert((intense.style ?? 0) > (base.style ?? 0), "intense raises style");
}

// Role presets
assert(presetForCharacterRole("narrator").style === 0, "narrator stable style 0");
assert(
  (presetForCharacterRole("protagonist").style ?? 0) >= 0.4,
  "protagonist expressive"
);
assert(
  resolveVoiceSettings(null, "guest").style === 0.15,
  "null settings → natural style"
);
assert(
  resolveVoiceSettings({ style: 0.9 }, "narrator").style === 0.9,
  "saved settings win"
);

// Sentence-aware split
{
  const sentence =
    "First sentence ends here. Second sentence is also here. Third keeps going.";
  const long = (sentence + " ").repeat(80);
  const parts = splitTextAtCharLimit(long, 2400);
  assert(parts.length > 1, "long text splits into multiple clips");
  assert(
    parts.every((p) => p.length <= 2400),
    "no chunk exceeds max chars"
  );
  assert(!parts.some((p) => p.includes("  ")), "chunks trimmed");
}

// Room tone vs silence
{
  const tone = roomTone(0.1);
  const sil = silence(0.1);
  assert(tone.length === Math.round(0.1 * AUDIOBOOK_SAMPLE_RATE), "room tone length");
  assert(peakAbs(tone) > 0, "room tone is not digital zero");
  assert(peakAbs(sil) === 0, "silence is zero");
}

// Per-clip loudness match
{
  const quiet = new Float32Array(AUDIOBOOK_SAMPLE_RATE);
  const loud = new Float32Array(AUDIOBOOK_SAMPLE_RATE);
  for (let i = 0; i < quiet.length; i++) {
    quiet[i] = Math.sin((i / AUDIOBOOK_SAMPLE_RATE) * 440 * Math.PI * 2) * 0.05;
    loud[i] = Math.sin((i / AUDIOBOOK_SAMPLE_RATE) * 440 * Math.PI * 2) * 0.8;
  }
  normalizeClipLoudness(quiet);
  normalizeClipLoudness(loud);
  const qDb = rmsDb(quiet);
  const lDb = rmsDb(loud);
  assert(Math.abs(qDb - CLIP_TARGET_RMS_DB) < 1.5, `quiet ~target (${qDb.toFixed(1)} dB)`);
  assert(Math.abs(lDb - CLIP_TARGET_RMS_DB) < 2.5, `loud ~target (${lDb.toFixed(1)} dB)`);
  assert(peakAbs(quiet) <= Math.pow(10, PEAK_CEILING_DB / 20) + 0.01, "quiet under peak");
  assert(peakAbs(loud) <= Math.pow(10, PEAK_CEILING_DB / 20) + 0.01, "loud under peak");
}

// Crossfade join length
{
  const a = new Float32Array(1000).fill(0.2);
  const b = new Float32Array(1000).fill(0.3);
  const joined = crossfadeConcat(a, b, 0.01);
  const overlap = Math.round(0.01 * AUDIOBOOK_SAMPLE_RATE);
  assert(
    joined.length === a.length + b.length - overlap,
    "crossfade length accounts for overlap"
  );
  const multi = crossfadeJoin([a, roomTone(0.05), b], 0.01);
  assert(multi.length > a.length, "multi join produces continuous buffer");
}

// Soft limiter
{
  const hot = new Float32Array(1000).fill(0.99);
  applySoftLimiter(hot, -3);
  assert(peakAbs(hot) <= Math.pow(10, -3 / 20) + 1e-6, "limiter respects ceiling");
}

if (failed > 0) {
  console.error(`\n${failed} assertion(s) failed`);
  process.exit(1);
}
console.log("\nAll audio quality smoke checks passed.");
