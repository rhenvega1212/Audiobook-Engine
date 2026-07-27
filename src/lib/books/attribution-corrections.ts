import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttributionCorrectionExample } from "@/lib/engine/attribution-examples";

/**
 * A single human correction to a line's speaker, captured at edit time — before
 * the wrong guess is overwritten. Feeds the per-series correction memory used
 * for AI few-shot examples, alias/gender learning, and the accuracy benchmark.
 */
export type CorrectionInput = {
  lineId: string;
  lineOrder: number | null;
  paragraphNum: number | null;
  lineText: string;
  oldSpeaker: string | null;
  newSpeaker: string;
  oldCharacterId?: string | null;
  newCharacterId?: string | null;
  wasAiReviewed?: boolean;
  priorConfidence?: string | null;
  priorFlagReason?: string | null;
};

/**
 * Only speaker *changes* to a real character teach us anything. Skip no-ops and
 * corrections to UNKNOWN (a human giving up isn't a positive example).
 */
function isTeachingCorrection(c: CorrectionInput): boolean {
  const oldSpeaker = (c.oldSpeaker ?? "").trim();
  const newSpeaker = c.newSpeaker.trim();
  if (!newSpeaker) return false;
  if (newSpeaker.toUpperCase() === "UNKNOWN") return false;
  return oldSpeaker !== newSpeaker;
}

/**
 * Persist human corrections. Best-effort: never blocks or fails the edit — if
 * the table isn't migrated yet or the insert errors, we log and move on.
 */
export async function recordAttributionCorrections(
  admin: SupabaseClient,
  bookId: string,
  corrections: CorrectionInput[]
): Promise<void> {
  try {
    const teaching = corrections.filter(isTeachingCorrection);
    if (teaching.length === 0) return;

    const { data: book } = await admin
      .from("books")
      .select("series_id")
      .eq("id", bookId)
      .maybeSingle();
    const seriesId = (book as { series_id?: string } | null)?.series_id ?? null;

    // Pull the immediate neighbors in one query so each example carries the
    // surrounding dialogue context (attribution is almost always contextual).
    const neededOrders = new Set<number>();
    for (const c of teaching) {
      if (c.lineOrder == null) continue;
      neededOrders.add(c.lineOrder - 1);
      neededOrders.add(c.lineOrder + 1);
    }

    const neighborByOrder = new Map<number, string>();
    if (neededOrders.size > 0) {
      const { data: neighbors } = await admin
        .from("tagged_lines")
        .select("line_order, speaker_label, line_text")
        .eq("book_id", bookId)
        .in("line_order", [...neededOrders]);
      for (const n of (neighbors ?? []) as {
        line_order: number;
        speaker_label: string;
        line_text: string;
      }[]) {
        neighborByOrder.set(n.line_order, `[${n.speaker_label}] ${n.line_text}`);
      }
    }

    const rows = teaching.map((c) => ({
      series_id: seriesId,
      book_id: bookId,
      line_id: c.lineId,
      line_order: c.lineOrder,
      paragraph_num: c.paragraphNum,
      line_text: c.lineText,
      context_before:
        c.lineOrder != null
          ? (neighborByOrder.get(c.lineOrder - 1) ?? null)
          : null,
      context_after:
        c.lineOrder != null
          ? (neighborByOrder.get(c.lineOrder + 1) ?? null)
          : null,
      source_paragraph: null,
      wrong_speaker: c.oldSpeaker ?? null,
      correct_speaker: c.newSpeaker,
      wrong_character_id: c.oldCharacterId ?? null,
      correct_character_id: c.newCharacterId ?? null,
      was_ai_reviewed: c.wasAiReviewed ?? false,
      prior_confidence: c.priorConfidence ?? null,
      prior_flag_reason: c.priorFlagReason ?? null,
      correction_type: null,
    }));

    const { error } = await admin
      .from("attribution_corrections")
      .insert(rows as never);
    if (error) {
      console.warn(
        "attribution_corrections insert skipped (run migration 20250709000000?):",
        error.message
      );
    }
  } catch (e) {
    console.warn("recordAttributionCorrections failed:", e);
  }
}

const DEFAULT_SERIES_EXAMPLE_LIMIT = 24;
const WHY_CONTEXT_MAX = 120;
const LINE_TEXT_MAX = 160;

function truncateForWhy(text: string, max = WHY_CONTEXT_MAX): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1)}…`;
}

function buildWhyFromRow(row: {
  line_text: string;
  context_before: string | null;
  context_after: string | null;
  correction_type: string | null;
  wrong_speaker: string | null;
  correct_speaker: string;
}): string {
  if (row.correction_type?.trim()) {
    return truncateForWhy(row.correction_type.trim(), 200);
  }

  const parts: string[] = [];
  const linePreview = truncateForWhy(row.line_text, LINE_TEXT_MAX);
  if (linePreview) {
    parts.push(`Line: "${linePreview}"`);
  }
  if (row.context_before?.trim()) {
    parts.push(`Before: ${truncateForWhy(row.context_before)}`);
  }
  if (row.context_after?.trim()) {
    parts.push(`After: ${truncateForWhy(row.context_after)}`);
  }
  if (parts.length === 0) {
    const wrong = row.wrong_speaker?.trim() || "unknown";
    return `Was ${wrong} → ${row.correct_speaker.trim()}.`;
  }
  return parts.join(" ");
}

function dedupeKey(ex: AttributionCorrectionExample): string {
  return [
    ex.wrong.trim().toLowerCase(),
    ex.correct.trim().toLowerCase(),
    ex.why.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80),
  ].join("|");
}

/**
 * Load recent human corrections for a series as AI few-shot examples.
 * Prefers overrides of AI suggestions, then newest. Best-effort: returns []
 * if the table is missing or the query fails.
 */
export async function loadSeriesAttributionExamples(
  admin: SupabaseClient,
  seriesId: string | null | undefined,
  options?: { limit?: number }
): Promise<AttributionCorrectionExample[]> {
  if (!seriesId) return [];

  const limit = options?.limit ?? DEFAULT_SERIES_EXAMPLE_LIMIT;

  try {
    // Prefer AI-override corrections (stronger teaching signal), then newest.
    // Fetch a bit over the limit so we can dedupe and still fill the cap.
    const fetchLimit = Math.min(Math.max(limit * 3, limit), 120);
    const { data, error } = await admin
      .from("attribution_corrections")
      .select(
        "line_order, line_text, context_before, context_after, wrong_speaker, correct_speaker, correction_type, was_ai_reviewed, created_at"
      )
      .eq("series_id", seriesId)
      .order("was_ai_reviewed", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(fetchLimit);

    if (error) {
      console.warn(
        "loadSeriesAttributionExamples skipped:",
        error.message
      );
      return [];
    }

    const examples: AttributionCorrectionExample[] = [];
    const seen = new Set<string>();

    for (const row of (data ?? []) as {
      line_order: number | null;
      line_text: string;
      context_before: string | null;
      context_after: string | null;
      wrong_speaker: string | null;
      correct_speaker: string;
      correction_type: string | null;
    }[]) {
      const correct = (row.correct_speaker ?? "").trim();
      if (!correct || correct.toUpperCase() === "UNKNOWN") continue;

      const wrong = (row.wrong_speaker ?? "").trim() || "unknown";
      const ex: AttributionCorrectionExample = {
        line_order: row.line_order ?? 0,
        wrong,
        correct,
        why: buildWhyFromRow({
          line_text: row.line_text ?? "",
          context_before: row.context_before,
          context_after: row.context_after,
          correction_type: row.correction_type,
          wrong_speaker: row.wrong_speaker,
          correct_speaker: correct,
        }),
      };

      const key = dedupeKey(ex);
      if (seen.has(key)) continue;
      seen.add(key);
      examples.push(ex);
      if (examples.length >= limit) break;
    }

    return examples;
  } catch (e) {
    console.warn("loadSeriesAttributionExamples failed:", e);
    return [];
  }
}
