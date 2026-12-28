/**
 * Imports keep a match's event and round in one text: "Armory Example Town | Round 3".
 * CSV files add the rating change behind it, and some stores use " | " inside
 * their event names ("SUN | 2:00PM | Blitz"), so the round has to be found from
 * the right. Firebase-free on purpose.
 */
const ROUND = /^(Round\b.*|P\d+|Top\s*\d+|Quarter.*|Semi.*|Finals?|Playoff|Skirmish)$/i;
const RATING = /^Rating:/i;

export interface NotesParts {
  event: string;
  /** As written: "Round 3", "Round P1", "Top 8", "Finals", … or "" */
  round: string;
}

export function splitNotes(notes: string | undefined | null): NotesParts {
  const parts = (notes ?? "").split(" | ").map((p) => p.trim());
  const end = parts.length > 1 && RATING.test(parts[parts.length - 1]) ? parts.length - 1 : parts.length;
  if (end > 1 && ROUND.test(parts[end - 1])) {
    return { event: parts.slice(0, end - 1).join(" | "), round: parts[end - 1] };
  }
  // No round we know: the first two parts, as always
  return { event: parts[0], round: end > 1 ? parts[1] : "" };
}
