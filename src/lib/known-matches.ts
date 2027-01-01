import { eventNameKey } from "./event-name";
import { matchFingerprint } from "./match-dedup";
import { splitNotes } from "./match-notes";

/**
 * Most newcomers are here already, without knowing it: their opponents brought in matches against
 * them. On the import page they type in their GEM ID and see how many. Shared by the function that
 * counts (netlify/functions/known-matches.mts) and that page. Firebase-free on purpose.
 */

/** Totals and nothing else, because anybody can type in anybody's GEM ID. */
export interface KnownMatches {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  events: number;
  opponents: number;
  /** Matches per year, such as { "2026": 11 } */
  years: Record<string, number>;
}

/** When Flesh and Blood came out. A few records have an impossible day, or none: they're in no year. */
const FIRST_YEAR = "2019";

/** A match as the opponent `by` recorded it. Two accounts of one person have the same `by`. */
export interface OpponentsRecord {
  by: string;
  date: string;
  notes: string;
  /** "win", "loss", "draw" or "bye", as the opponent sees it */
  result: string;
}

/** Most have 8 digits, those of some early players have 5. People paste "GEM ID: 12345678", too. */
export function readGemId(text: string): string | null {
  const numbers = text.split(/\D+/);
  // What was pasted can have another number in it: "Player 2: 12345678"
  const digits = numbers.find((n) => n.length === 8) ?? numbers.join("");
  return /^\d{4,10}$/.test(digits) ? digits : null;
}

/** The records are the opponents', so what they won is what this player lost. */
export function sumUp(records: OpponentsRecord[]): KnownMatches | null {
  const known = { matches: 0, wins: 0, losses: 0, draws: 0 };
  const events = new Set<string>();
  const opponents = new Set<string>();
  const years: Record<string, number> = {};
  const seen = new Set<string>();
  for (const { by, date, notes, result } of records) {
    // From two accounts of one opponent
    const match = `${by}|${matchFingerprint({ date, notes, result })}`;
    if (seen.has(match)) continue;
    seen.add(match);
    if (result === "loss") known.wins++;
    else if (result === "win") known.losses++;
    else if (result === "draw") known.draws++;
    else continue;
    known.matches++;
    opponents.add(by);
    events.add(`${date} ${eventNameKey(splitNotes(notes).event)}`);
    const year = /^20\d\d/.exec(date)?.[0];
    if (year && year >= FIRST_YEAR) years[year] = (years[year] ?? 0) + 1;
  }
  return known.matches > 0 ? { ...known, events: events.size, opponents: opponents.size, years } : null;
}
