/**
 * Infer dialogue delivery intensity from speech-tag verbs in line text.
 * Used to nudge ElevenLabs voice_settings per clip (no STS).
 */

export type DeliveryIntensity = "soft" | "neutral" | "intense";

const SOFT_VERBS = new Set([
  "whispered",
  "whispers",
  "murmured",
  "murmurs",
  "muttered",
  "mutters",
  "breathed",
  "breathes",
  "sighed",
  "sighs",
  "sobbed",
  "sobs",
  "moaned",
  "moans",
  "hissed",
  "hisses",
]);

const INTENSE_VERBS = new Set([
  "shouted",
  "shouts",
  "yelled",
  "yells",
  "shrieked",
  "shrieks",
  "snapped",
  "snaps",
  "snarled",
  "snarls",
  "growled",
  "growls",
  "exclaimed",
  "exclaims",
  "demanded",
  "demands",
  "cried",
  "cries",
  "ordered",
  "orders",
  "commanded",
  "commands",
  "roared",
  "roars",
  "bellowed",
  "bellows",
  "screamed",
  "screams",
]);

const VERB_RE = /\b([a-z]+)\b/gi;

/**
 * Classify delivery from raw manuscript line text (including speech tags).
 * Prefers intense over soft when both appear; otherwise neutral.
 */
export function deliveryFromSpeechTag(
  lineText: string | null | undefined
): DeliveryIntensity {
  if (!lineText?.trim()) return "neutral";

  let soft = false;
  let intense = false;
  VERB_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = VERB_RE.exec(lineText)) !== null) {
    const verb = match[1]!.toLowerCase();
    if (INTENSE_VERBS.has(verb)) intense = true;
    if (SOFT_VERBS.has(verb)) soft = true;
  }

  if (intense) return "intense";
  if (soft) return "soft";
  return "neutral";
}
