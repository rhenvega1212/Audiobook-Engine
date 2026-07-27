import { Mp3Encoder } from "@breezystack/lamejs";

/**
 * Browser-only audio mastering utilities for producing upload-ready audiobook
 * files. Every clip returned by ElevenLabs is decoded to mono 44.1kHz PCM,
 * loudness-matched per clip, concatenated with crossfaded room-tone gaps,
 * chapter-normalized, soft-limited, and encoded to a 192 kbps CBR MP3
 * (ACX / Findaway / Spotify spec).
 *
 * These functions rely on the Web Audio API and must run in the browser
 * (except pure PCM helpers, which are safe in Node for unit checks).
 */

export const AUDIOBOOK_SAMPLE_RATE = 44100;
export const AUDIOBOOK_MP3_KBPS = 192;

/** Per-clip and chapter RMS target (ACX window −23…−18). */
export const CLIP_TARGET_RMS_DB = -20;
/** Required maximum peak. */
export const PEAK_CEILING_DB = -3;
/** Soft noise floor for “room tone” gaps (~−48 dBFS). */
export const ROOM_TONE_LEVEL_DB = -48;

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

let sharedDecodeContext: AudioContext | null = null;

function getDecodeContext(): AudioContext {
  if (!sharedDecodeContext) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    sharedDecodeContext = new Ctor();
  }
  return sharedDecodeContext;
}

/**
 * Decode an encoded audio clip (MP3 from ElevenLabs) into a mono Float32 PCM
 * buffer resampled to 44.1kHz. Uses an OfflineAudioContext so decoding,
 * downmix-to-mono, and resampling all happen in one pass.
 */
export async function decodeToMonoPcm(
  encoded: ArrayBuffer
): Promise<Float32Array> {
  const decodeCtx = getDecodeContext();
  // slice(0) guards against the buffer being detached/neutered elsewhere.
  const decoded = await decodeCtx.decodeAudioData(encoded.slice(0));

  const frameCount = Math.ceil(decoded.duration * AUDIOBOOK_SAMPLE_RATE);
  const offline = new OfflineAudioContext(
    1,
    Math.max(1, frameCount),
    AUDIOBOOK_SAMPLE_RATE
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0).slice();
}

/** A buffer of digital silence (legacy; prefer roomTone for audible gaps). */
export function silence(seconds: number): Float32Array {
  return new Float32Array(Math.round(seconds * AUDIOBOOK_SAMPLE_RATE));
}

/**
 * Very quiet white noise used as continuous studio air between clips
 * so gaps don’t sound like digital holes.
 */
export function roomTone(seconds: number): Float32Array {
  const n = Math.max(0, Math.round(seconds * AUDIOBOOK_SAMPLE_RATE));
  const out = new Float32Array(n);
  const amp = dbToLinear(ROOM_TONE_LEVEL_DB);
  for (let i = 0; i < n; i++) {
    out[i] = (Math.random() * 2 - 1) * amp;
  }
  return out;
}

/** Concatenate PCM segments into a single buffer (hard abut, no crossfade). */
export function concatPcm(segments: Float32Array[]): Float32Array {
  let total = 0;
  for (const seg of segments) total += seg.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const seg of segments) {
    out.set(seg, offset);
    offset += seg.length;
  }
  return out;
}

/**
 * Equal-power crossfade of two mono buffers. Overlap length is clamped to
 * the shorter buffer so short clips still join cleanly.
 */
export function crossfadeConcat(
  a: Float32Array,
  b: Float32Array,
  crossfadeSec: number
): Float32Array {
  const n = Math.min(
    Math.round(crossfadeSec * AUDIOBOOK_SAMPLE_RATE),
    a.length,
    b.length
  );
  if (n <= 0 || a.length === 0) return b.length ? b.slice() : a.slice();
  if (b.length === 0) return a.slice();

  const out = new Float32Array(a.length + b.length - n);
  const aKeep = a.length - n;
  if (aKeep > 0) out.set(a.subarray(0, aKeep), 0);

  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 1 : i / (n - 1);
    const fadeOut = Math.cos((t * Math.PI) / 2);
    const fadeIn = Math.sin((t * Math.PI) / 2);
    out[aKeep + i] = a[aKeep + i]! * fadeOut + b[i]! * fadeIn;
  }

  if (b.length > n) out.set(b.subarray(n), aKeep + n);
  return out;
}

/** Sequentially crossfade-join an ordered list of segments. */
export function crossfadeJoin(
  segments: Float32Array[],
  crossfadeSec: number
): Float32Array {
  const nonempty = segments.filter((s) => s.length > 0);
  if (nonempty.length === 0) return new Float32Array(0);
  let acc = nonempty[0]!;
  for (let i = 1; i < nonempty.length; i++) {
    acc = crossfadeConcat(acc, nonempty[i]!, crossfadeSec);
  }
  return acc;
}

function measureRmsAndPeak(pcm: Float32Array): { rms: number; peak: number } {
  let sumSquares = 0;
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const sample = pcm[i]!;
    sumSquares += sample * sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }
  return {
    rms: pcm.length === 0 ? 0 : Math.sqrt(sumSquares / pcm.length),
    peak,
  };
}

/**
 * Apply a linear gain that targets RMS, pulled back if peaks would exceed the
 * ceiling. Does not hard-clip; pair with applySoftLimiter afterward.
 */
function applyTargetGain(
  pcm: Float32Array,
  targetRmsDb: number,
  peakCeilingDb: number
): number {
  if (pcm.length === 0) return 1;
  const { rms, peak } = measureRmsAndPeak(pcm);
  if (rms === 0) return 1;

  let gain = dbToLinear(targetRmsDb) / rms;
  const peakCeiling = dbToLinear(peakCeilingDb);
  if (peak * gain > peakCeiling) {
    gain = peakCeiling / peak;
  }

  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = pcm[i]! * gain;
  }
  return gain;
}

/**
 * Per-clip loudness match so quieter/louder cast voices sit at the same level
 * before assembly.
 */
export function normalizeClipLoudness(pcm: Float32Array): number {
  return applyTargetGain(pcm, CLIP_TARGET_RMS_DB, PEAK_CEILING_DB);
}

/**
 * Chapter-level loudness normalize to the ACX RMS window with peak ceiling.
 */
export function normalizeLoudness(pcm: Float32Array): number {
  return applyTargetGain(pcm, CLIP_TARGET_RMS_DB, PEAK_CEILING_DB);
}

/**
 * Soft knee limiter toward the peak ceiling (replaces hard ±1 clipping).
 */
export function applySoftLimiter(
  pcm: Float32Array,
  ceilingDb: number = PEAK_CEILING_DB
): void {
  const ceiling = dbToLinear(ceilingDb);
  const knee = ceiling * 0.85;
  const head = Math.max(1e-12, ceiling - knee);

  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i]!;
    const sign = v < 0 ? -1 : 1;
    let a = Math.abs(v);
    if (a > knee) {
      a = knee + head * Math.tanh((a - knee) / head);
    }
    if (a > ceiling) a = ceiling;
    pcm[i] = sign * a;
  }
}

function floatToInt16(pcm: Float32Array): Int16Array {
  const out = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]!));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/**
 * Encode a mono Float32 PCM buffer to a 192 kbps CBR 44.1kHz MP3 Blob.
 */
export function encodeMp3(pcm: Float32Array): Blob {
  const encoder = new Mp3Encoder(1, AUDIOBOOK_SAMPLE_RATE, AUDIOBOOK_MP3_KBPS);
  const samples = floatToInt16(pcm);
  const blockSize = 1152;
  const chunks: Uint8Array[] = [];

  for (let i = 0; i < samples.length; i += blockSize) {
    const slice = samples.subarray(i, i + blockSize);
    const encoded = encoder.encodeBuffer(slice);
    if (encoded.length > 0) chunks.push(encoded);
  }
  const tail = encoder.flush();
  if (tail.length > 0) chunks.push(tail);

  return new Blob(chunks as BlobPart[], { type: "audio/mpeg" });
}

/** Duration in seconds of a PCM buffer at the audiobook sample rate. */
export function pcmDurationSeconds(pcm: Float32Array): number {
  return pcm.length / AUDIOBOOK_SAMPLE_RATE;
}
