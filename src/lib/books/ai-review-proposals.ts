import type { AiConfidence } from "@/lib/confidence";

/**
 * Auto-clear flags when Claude is highly confident, or when it confirms the
 * existing speaker at medium+ (same speaker — no need to park in the human queue).
 * Keep flagged on speaker changes at medium/low, UNKNOWN, or uncertain flips.
 */
export function shouldClearFlagAfterApply(
  speaker: string,
  confidence: string,
  hadFlag: boolean,
  options?: { speakerUnchanged?: boolean }
): boolean {
  if (!hadFlag) return false;
  if (speaker === "UNKNOWN") return false;
  if (confidence === "high") return true;
  if (
    options?.speakerUnchanged === true &&
    (confidence === "medium" || confidence === "high")
  ) {
    return true;
  }
  return false;
}

export function flagReasonAfterApply(
  oldSpeaker: string,
  newSpeaker: string,
  oldFlag: string | null,
  confidence: string,
  clearFlag: boolean
): string | null {
  if (clearFlag) return null;
  if (newSpeaker !== oldSpeaker) {
    return `ai_reviewed (was: ${oldFlag ?? "none"}; changed: ${oldSpeaker} → ${newSpeaker})`;
  }
  if (oldFlag) return `ai_confirmed (was: ${oldFlag})`;
  if (confidence === "low" || confidence === "medium") {
    return "ai_re_review_uncertain";
  }
  return oldFlag;
}

export type AiReviewProposal = {
  line_id: string;
  global_index: number;
  line_order: number;
  old_speaker: string;
  new_speaker: string;
  confidence: string;
  line_text: string;
  flag_reason: string | null;
  changed: boolean;
};

export type AiReviewApplyItem = {
  line_id: string;
  speaker: string;
  confidence: string;
  accept: boolean;
};

export type AiReviewAppliedChange = {
  line_id: string;
  speaker_label: string;
  speaker_character_id: string | null;
  confidence: AiConfidence;
  flag_reason: string | null;
};
