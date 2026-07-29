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

/**
 * Common words mis-parsed as speaker names by the rules engine.
 *
 * Built up reactively for a while (specific words added as they were spotted
 * in specific books), which meant whole categories of ordinary function
 * words — pronouns, conjunctions, prepositions, temporal adverbs, auxiliary
 * verbs — were never covered and kept slipping through on every new import.
 * Organized by category below so the next gap is easy to spot and patch.
 */
const BLOCKLIST = new Set([
  // Personal / possessive / relative pronouns
  "he", "him", "his", "she", "her", "hers", "it", "its", "they", "them",
  "their", "theirs", "we", "us", "our", "ours", "you", "your", "yours",
  "i", "me", "my", "mine", "who", "whom", "whose", "whoever", "whomever",
  "someone", "somebody", "something", "anyone", "anybody", "anything",
  "everyone", "everybody", "everything", "no one", "nobody", "nothing",

  // Conjunctions
  "and", "but", "or", "nor", "so", "yet", "as", "although", "though",
  "because", "since", "unless", "until", "while", "whereas", "if",
  "whether",

  // Prepositions
  "in", "on", "at", "to", "from", "by", "for", "of", "about", "into",
  "onto", "upon", "over", "under", "through", "between", "among", "with",
  "without", "against", "during", "before", "after", "besides", "despite",

  // Locative / temporal / sequence adverbs
  "there", "here", "then", "now", "next", "once", "just", "finally",
  "meanwhile", "afterward", "afterwards", "soon", "later", "today",
  "tomorrow", "yesterday", "eventually", "immediately", "suddenly",
  "already", "still", "again",

  // Auxiliary / modal verbs — NOTE: "don" deliberately excluded even though
  // it would catch "Don't" sentence-starters, because it collides with the
  // real first name "Don." A false negative here is safer than blocking a
  // legitimate character.
  "was", "were", "is", "are", "am", "been", "being", "had", "have", "has",
  "did", "do", "does", "would", "could", "should", "will", "can", "must",
  "might", "shall", "won", "isn", "aren", "wasn", "weren", "didn",
  "doesn", "hadn", "hasn", "haven", "wouldn", "couldn", "shouldn",

  // Generic roles/titles used as a placeholder instead of a real name, and
  // nationality/language adjectives — neither is a person's name on its own.
  "crew", "detective", "officer", "sheriff", "doctor", "waiter",
  "waitress", "italian", "spanish", "french", "irish", "american",
  "americans",

  // Articles / determiners / quantifiers
  "the", "a", "an", "all", "some", "any", "each", "every", "both",
  "either", "neither", "many", "few", "several", "most", "such", "one",
  "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",

  // Interjections / fillers
  "oh", "ooh", "wow", "yeah", "yep", "yes", "okay", "uh", "huh", "hey",
  "hi", "hello", "well", "actually", "besides", "right", "good", "fine",
  "sorry", "god", "gosh",

  // Question / relative words
  "what", "whatever", "when", "whenever", "where", "wherever", "why",
  "how",

  // Original book-specific entries — kept from prior sessions
  "antonio", "bellisima", "bellissima", "caf", "get it",
  "grapes", "hear", "inferno", "let", "like", "long", "looks", "sodium",
  "maybe", "mr", "no", "out", "remember", "tell", "that", "this",
  "unknown", "narrator",
]);

const MIN_LINES_FOR_NEW_CHARACTER = 2;

/**
 * The two-word NAME_RE match (`[A-Z][a-z]+ [A-Z][a-z]+`) greedily pairs a
 * leading function word with a real name that happens to follow it —
 * "As Nikki turned to leave," "Had Blake not intervened," "Maybe Derek
 * knew" — producing junk candidates like "As Nikki" or "Had Blake" that a
 * whole-string blocklist check can't catch, since only the first of the two
 * words is actually the problem. Checking the first word alone closes that
 * gap for any multi-word candidate.
 */
function firstWordIsBlocklisted(trimmed: string): boolean {
  const first = trimmed.split(/\s+/)[0]!.toLowerCase();
  return BLOCKLIST.has(first);
}

/** Looks like a proper name (capitalized word(s)), not a sentence fragment. */
function looksLikeProperName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (!/^[A-Z]/.test(trimmed)) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  if (BLOCKLIST.has(trimmed.toLowerCase())) return false;
  if (firstWordIsBlocklisted(trimmed)) return false;
  const words = trimmed.split(/\s+/);
  if (words.length === 1 && words[0].length < 3) return false;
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
 * Relaxed name check for pre-attribution roster seeding. A single mention in the
 * manuscript is enough — we assign lines later; missing a real character hurts
 * more than adding a junk row the user can delete.
 */
export function isSeedableCharacterName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (!/^[A-Z]/.test(trimmed)) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  if (BLOCKLIST.has(trimmed.toLowerCase())) return false;
  if (firstWordIsBlocklisted(trimmed)) return false;
  if (CANONICAL_CAST_NAMES.has(trimmed)) return false;
  const words = trimmed.split(/\s+/);
  if (words.length === 1 && words[0]!.length < 2) return false;
  return true;
}
