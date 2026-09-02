/** Core Wine Lover's cast — never auto-deleted by cleanup. */
export const CANONICAL_CAST_NAMES = new Set([
  "Narrator",
  "Nikki Sands",
  "Derek Malveaux",
  "Isabel",
  "Susan",
  "Andres",
  "Pamela",
  "Jennifer",
  "Blake",
  "Marty",
]);

/** Common words / pronouns mis-parsed as speaker names by the rules engine. */
const BLOCKLIST = new Set([
  "about",
  "actually",
  "after",
  "again",
  "all",
  "always",
  "americans",
  "an",
  "and",
  "antonio",
  "any",
  "anyhow",
  "are",
  "aren",
  "as",
  "at",
  "aw",
  "back",
  "be",
  "because",
  "been",
  "bellisima",
  "bellissima",
  "besides",
  "better",
  "book",
  "boy",
  "but",
  "by",
  "caf",
  "came",
  "can",
  "come",
  "could",
  "dammit",
  "darn",
  "did",
  "didn",
  "do",
  "does",
  "doing",
  "don",
  "doubtful",
  "dr",
  "even",
  "ever",
  "every",
  "everyone",
  "everything",
  "few",
  "fine",
  "first",
  "for",
  "free",
  "from",
  "get",
  "get it",
  "go",
  "going",
  "god",
  "good",
  "got",
  "grapes",
  "great",
  "guess",
  "had",
  "ha",
  "hardly",
  "have",
  "haven",
  "he",
  "hear",
  "hello",
  "here",
  "hey",
  "hi",
  "his",
  "how",
  "however",
  "if",
  "in",
  "inferno",
  "irish",
  "is",
  "isn",
  "it",
  "its",
  "job",
  "just",
  "keep",
  "kind",
  "leave",
  "let",
  "life",
  "like",
  "listen",
  "long",
  "look",
  "looks",
  "love",
  "maybe",
  "might",
  "mind",
  "more",
  "most",
  "mr",
  "must",
  "my",
  "name",
  "next",
  "nice",
  "no",
  "nope",
  "not",
  "now",
  "of",
  "oh",
  "okay",
  "on",
  "once",
  "one",
  "only",
  "or",
  "other",
  "our",
  "out",
  "people",
  "perhaps",
  "play",
  "please",
  "plus",
  "pretty",
  "put",
  "quite",
  "real",
  "really",
  "remember",
  "right",
  "same",
  "say",
  "see",
  "she",
  "shut",
  "some",
  "somebody",
  "someone",
  "something",
  "sometimes",
  "sorry",
  "sounds",
  "start",
  "stop",
  "strange",
  "sure",
  "surely",
  "take",
  "tell",
  "thank",
  "thanks",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "things",
  "this",
  "those",
  "to",
  "too",
  "trust",
  "try",
  "uh",
  "um",
  "us",
  "very",
  "want",
  "was",
  "watch",
  "we",
  "well",
  "what",
  "whatever",
  "when",
  "where",
  "who",
  "why",
  "will",
  "with",
  "women",
  "won",
  "work",
  "would",
  "wow",
  "yeah",
  "yep",
  "yes",
  "you",
  "your",
  "unknown",
  "narrator",
]);

const MIN_LINES_FOR_NEW_CHARACTER = 2;

/** Looks like a proper name (capitalized word(s)), not a sentence fragment. */
export function looksLikeProperName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (!/^[A-Z]/.test(trimmed)) return false;
  if (
    /^(If|Did|When|Where|Why|How|What|Are|Is|Was|Were|Has|Have|Can|Could|Will|Would|Should|And|But|Or|So|Because|About|As|At|By|For|From|In|Of|On|To|With|Without|After|Before|During|While|Since|Until|Unless|Although|Though|Even|Just|Only|Also|Still|Yet|Then|Now|Here|There|This|That|These|Those|My|Your|His|Her|Its|Our|Their)\s/i.test(
      trimmed
    )
  ) {
    return false;
  }
  if (/[.!?]$/.test(trimmed)) return false;

  const words = trimmed.split(/\s+/);
  const first = words[0]!.toLowerCase();
  if (BLOCKLIST.has(first) || BLOCKLIST.has(trimmed.toLowerCase())) return false;

  // Single-token names need at least 3 letters (blocks "My", "He", "Or", etc.).
  if (words.length === 1 && words[0]!.length < 3) return false;

  // Reject multi-word phrases where every token is a common word.
  if (words.length > 1 && words.every((w) => BLOCKLIST.has(w.toLowerCase()))) {
    return false;
  }

  return true;
}

/**
 * Whether an unknown speaker from the engine should become a series character row.
 */
export function isValidNewCharacter(name: string, lineCount: number): boolean {
  if (lineCount < MIN_LINES_FOR_NEW_CHARACTER) return false;
  if (!looksLikeProperName(name)) return false;
  if (CANONICAL_CAST_NAMES.has(name)) return false;
  return true;
}

export function isJunkCharacterName(name: string): boolean {
  if (CANONICAL_CAST_NAMES.has(name)) return false;
  return !looksLikeProperName(name);
}

/**
 * Relaxed name check for pre-attribution roster seeding — same rules as
 * looksLikeProperName so junk like "My" never becomes a cast row.
 */
export function isSeedableCharacterName(name: string): boolean {
  if (CANONICAL_CAST_NAMES.has(name.trim())) return true;
  return looksLikeProperName(name);
}
