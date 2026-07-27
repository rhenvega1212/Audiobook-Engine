/**
 * Shared audiobook pacing constants and gap rules.
 * Used by the Produce/Downloads export path and Listen live inter-block waits.
 */

export const ROOM_TONE_START_SEC = 0.6;
export const ROOM_TONE_END_SEC = 1.5;
/** Between different non-narrator speakers. */
export const GAP_SPEAKER_CHANGE_SEC = 0.32;
/** Between multi-clip splits of the same speaker. */
export const GAP_SAME_SPEAKER_CLIP_SEC = 0.08;
/** Narrator ↔ character turn (scene beat). */
export const GAP_AFTER_BEAT_SEC = 0.55;
/** Equal-power crossfade at joins. */
export const CROSSFADE_SEC = 0.025;

export function isNarratorLabel(speakerLabel: string): boolean {
  return speakerLabel.trim().toLowerCase() === "narrator";
}

/**
 * Silence/room-tone duration between two consecutive speaker blocks.
 */
export function gapSecondsBetweenBlocks(
  prevSpeaker: string,
  nextSpeaker: string
): number {
  if (prevSpeaker === nextSpeaker) return GAP_SAME_SPEAKER_CLIP_SEC;
  if (isNarratorLabel(prevSpeaker) || isNarratorLabel(nextSpeaker)) {
    return GAP_AFTER_BEAT_SEC;
  }
  return GAP_SPEAKER_CHANGE_SEC;
}
