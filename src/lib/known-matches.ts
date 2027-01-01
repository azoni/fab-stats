import type { MatchRecord } from "@/types";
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

/** A match as the opponent `by` recorded it. */
export type OpponentsRecord = Pick<MatchRecord, "date" | "result" | "notes"> & { by: string };

/** Most have 8 digits, those of some early players have 5. People paste "GEM ID: 12345678", too. */
export function readGemId(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  return /^\d{4,10}$/.test(digits) ? digits : null;
}

/** The records are the opponents', so what they won is what this player lost. */
export function sumUp(records: OpponentsRecord[]): KnownMatches | null {
  const known = { matches: 0, wins: 0, losses: 0, draws: 0 };
  const events = new Set<string>();
  const opponents = new Set<string>();
  const years: Record<string, number> = {};
  for (const { by, date, notes, result } of records) {
    if ((result as string) === "loss") known.wins++;
    else if ((result as string) === "win") known.losses++;
    else if ((result as string) === "draw") known.draws++;
    else continue;
    known.matches++;
    opponents.add(by);
    events.add(`${date} ${splitNotes(notes).event.toLowerCase()}`);
    const year = /^20\d\d/.exec(date)?.[0];
    if (year && year >= FIRST_YEAR) years[year] = (years[year] ?? 0) + 1;
  }
  return known.matches > 0 ? { ...known, events: events.size, opponents: opponents.size, years } : null;
}
