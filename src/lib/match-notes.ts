/**
 * Imports keep a match's event and round in one text: "Armory Example Town | Round 3".
 * CSV files add the rating change behind it, and some stores use " | " inside
 * their event names ("SUN | 2:00PM | Blitz"), so the round has to be found from
 * the right. Firebase-free on purpose.
 */
const ROUND = /^(Round\b.*|P\d+|Top\s*\d+|Quarter.*|Semi.*|Finals?|Playoff|Skirmish)$/i;
const CUT_ROUND = /^(P\d+|Playoff|Top\s*\d+|Quarter.*|Semi.*|Finals?)$/i;
const RATING = /^Rating:/i;

export interface NotesParts {
  event: string;
  /** As written: "Round 3", "Round P1", "Top 8", "Finals", … or "" */
  round: string;
}

function parse(notes: string | undefined | null): NotesParts & { rating: string } {
  const parts = (notes ?? "").split(" | ").map((p) => p.trim());
  const rating = parts.length > 1 && RATING.test(parts[parts.length - 1]) ? parts[parts.length - 1] : "";
  const end = rating ? parts.length - 1 : parts.length;
  if (end > 1 && ROUND.test(parts[end - 1])) {
    return { event: parts.slice(0, end - 1).join(" | "), round: parts[end - 1], rating };
  }
  // No round we know: the first two parts, as always
  return { event: parts[0], round: end > 1 ? parts[1] : "", rating };
}

export function splitNotes(notes: string | undefined | null): NotesParts {
  const { event, round } = parse(notes);
  return { event, round };
}

/** The round of an extension or sync entry. GEM numbers the matches of the cut too, and
 *  that number says how far a player got, so a plain "Playoff" doesn't drop it. */
export function roundFromEntry(entry: { round?: number; roundLabel?: string }): string {
  if (entry.roundLabel === "Playoff" && entry.round) return `Round P${entry.round}`;
  return entry.roundLabel || `Round ${entry.round || 0}`;
}

/** The same notes with another round. */
export function withRound(notes: string | undefined | null, round: string): string {
  const { event, rating } = parse(notes);
  return [event, round, rating].filter(Boolean).join(" | ");
}

/** The notes of a CSV import: only those carry the rating change. */
export function hasRating(notes: string | undefined | null): boolean {
  return parse(notes).rating !== "";
}

const withoutPrefix = (round: string) => round.replace(/^Round\b\s*/i, "").trim();

/** A round of the cut, however it's written: "Round P2", "Playoff", "Top 8", "Finals", … */
export function isCutRound(round: string): boolean {
  return CUT_ROUND.test(withoutPrefix(round));
}

/**
 * One spelling per round, for comparing two records of the same match: "3" for
 * "Round 3", "P" for every round of the cut (each import writes those its own way,
 * and nobody meets the same opponent twice in a cut), "" when the round isn't known.
 */
export function roundKey(round: string): string {
  if (isCutRound(round)) return "P";
  const core = withoutPrefix(round).toLowerCase();
  return /^0*$/.test(core) ? "" : core;
}
