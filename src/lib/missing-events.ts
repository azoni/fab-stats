import type { MatchRecord } from "@/types";
import { eventNameKey } from "./event-name";
import type { OpponentsRecord } from "./known-matches";
import { matchFingerprint } from "./match-dedup";
import { roundKey, splitNotes } from "./match-notes";

/**
 * What has a player played since their last import? As soon as one of their opponents has imported,
 * the site knows. The function netlify/functions/missing-events.mts counts it for the home page.
 * Firebase-free on purpose.
 */

/** Totals, like everything that opponents' records tell about a GEM ID */
export interface MissingEvents {
  /** The player has imported up to this day */
  since: string;
  events: number;
  matches: number;
}

/** What tells whether two matches are from the same event */
type EventFacts = Pick<MatchRecord, "date" | "notes" | "gemEventId" | "dateGuessed">;
/** A match in the player's own list */
export type OwnMatch = EventFacts & { opponentGemId?: string };
/** The same match in the list of the opponent `by`: their GEM ID, if the site knows it */
export type EventRecord = OpponentsRecord & EventFacts;

const DAY = 24 * 60 * 60_000;
/** Some ways of importing are off by a day */
const OFF = 1;
/** GEM shows no day while an event is running, so the day of the import stands for it: up to so much later */
const LATE = 10;

/** A few matches have no day, or one that's years ahead. */
const isDay = (date: string) => /^20\d\d-\d\d-\d\d$/.test(date) && Date.parse(date) < Date.now() + DAY;

const factsOf = (m: EventFacts) => ({
  number: m.gemEventId ?? "",
  day: Date.parse(m.date) / DAY,
  name: eventNameKey(splitNotes(m.notes).event),
  late: m.dateGuessed ? LATE : OFF,
});

/**
 * GEM's number of an event is the same for everybody, so with one on both sides it decides.
 * Without, the same day is enough, and around that day the same name or the same opponent.
 * The name alone says little: an Armory has it every week.
 */
function isSameEvent(one: EventFacts, other: EventFacts, sameOpponent = false): boolean {
  const [a, b] = [factsOf(one), factsOf(other)];
  if (a.number && b.number) return a.number === b.number;
  const later = a.day - b.day;
  if (later === 0 || (sameOpponent && Math.abs(later) <= OFF)) return true;
  return a.name === b.name && later <= a.late && later >= -b.late;
}

/**
 * A match that both players have in their list. Anything can stand in a profile as the GEM ID, such
 * as one with a wrong digit. It's the player's own if there's such a match.
 */
function isSameMatch(own: OwnMatch, record: EventRecord): boolean {
  if (own.opponentGemId !== record.by) return false;
  const [mine, theirs] = [own, record].map((m) => roundKey(splitNotes(m.notes).round));
  return mine !== "" && mine === theirs && isSameEvent(own, record, true);
}

/** The day up to which the player has imported. What they log by hand has no GEM ID, and says nothing about that. */
export function importedUntil(own: readonly OwnMatch[]): string | null {
  const days = own.filter((m) => m.opponentGemId && isDay(m.date)).map((m) => m.date);
  return days.sort().at(-1) ?? null;
}

/**
 * The events since then that only opponents' records have. Null if there are none, or if no match on
 * both sides shows that the records are about this player. What they have deleted isn't missing.
 */
export function missingEvents(
  records: readonly EventRecord[],
  own: readonly OwnMatch[],
  deleted: readonly OwnMatch[] = [],
): MissingEvents | null {
  const since = importedUntil(own);
  if (!since || !records.some((r) => own.some((o) => isSameMatch(o, r)))) return null;
  const later = records.filter((m) => m.result !== "bye" && isDay(m.date) && m.date > since);
  const events: EventRecord[][] = [];
  // Of two opponents at one event, one can have brought GEM's number of it, the other only day and name
  for (const m of [...later.filter((r) => r.gemEventId), ...later.filter((r) => !r.gemEventId)]) {
    const event = events.find((e) => e.some((r) => isSameEvent(r, m)));
    if (event) event.push(m);
    else events.push([m]);
  }
  const known = [...own, ...deleted];
  const isKnown = (m: EventRecord) => known.some((k) => isSameEvent(k, m, k.opponentGemId === m.by));
  const missing = events.filter((e) => !e.some(isKnown));
  if (missing.length === 0) return null;
  // The same match can come from two accounts of one person
  const matches = missing.map((e) => new Set(e.map((m) => `${m.by}|${matchFingerprint(m)}`)).size);
  return { since, events: missing.length, matches: matches.reduce((sum, n) => sum + n) };
}
