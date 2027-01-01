import type { MatchRecord } from "@/types";
import { eventNameKey } from "./event-name";
import type { OpponentsRecord } from "./known-matches";
import { hasGuessedDate, matchFingerprint } from "./match-dedup";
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
type EventFacts = Pick<MatchRecord, "date" | "notes" | "gemEventId" | "dateGuessed"> & { createdAt?: string };
/** A match in the player's own list */
export type OwnMatch = EventFacts & { opponentGemId?: string; source?: string };
/** The same match in the list of the opponent `by`: their GEM ID, if the site knows it */
export type EventRecord = OpponentsRecord & EventFacts;

const DAY = 24 * 60 * 60_000;
/** GEM shows no day while an event is running, so the day of the import stands for it: up to so much later */
const LATE = 10;
/** Some ways of importing are off by a day */
const OFF = 1;

const isDay = (date: string) => /^20\d\d-\d\d-\d\d$/.test(date);

const read = (m: EventFacts) => ({
  number: m.gemEventId ?? "",
  day: Date.parse(m.date) / DAY,
  name: eventNameKey(splitNotes(m.notes).event),
  guessed: hasGuessedDate(m),
});

/**
 * GEM's number of an event is the same for everybody, so with one on both sides it decides.
 * Without, a match of that day is enough, and around that day the same name or the same opponent.
 * The name alone says little: an Armory has it every week.
 */
function isSameEvent(own: OwnMatch, record: EventRecord): boolean {
  const [mine, theirs] = [read(own), read(record)];
  if (mine.number && theirs.number) return mine.number === theirs.number;
  const later = mine.day - theirs.day;
  if (later === 0 || (Math.abs(later) <= OFF && own.opponentGemId === record.by)) return true;
  return mine.name === theirs.name && later >= -(theirs.guessed ? LATE : OFF) && later <= (mine.guessed ? LATE : OFF);
}

/**
 * A match that both players have in their list. Anything can stand in a profile as the GEM ID, such
 * as one with a wrong digit. It's the player's own if there's such a match.
 */
function isSameMatch(own: OwnMatch, record: EventRecord): boolean {
  if (own.opponentGemId !== record.by || Math.abs(read(own).day - read(record).day) > OFF) return false;
  const [mine, theirs] = [own, record].map((m) => roundKey(splitNotes(m.notes).round));
  return mine !== "" && mine === theirs;
}

/** The day up to which the player has imported. What they logged by hand says nothing about that. */
export function importedUntil(own: readonly OwnMatch[]): string | null {
  const days = own.filter((m) => m.source !== "manual" && isDay(m.date)).map((m) => m.date);
  return days.sort().at(-1) ?? null;
}

/**
 * The events since then that only opponents' records have. Null if there are none, or if no match on
 * both sides shows that the records are about this player.
 */
export function missingEvents(records: readonly EventRecord[], own: readonly OwnMatch[]): MissingEvents | null {
  const since = importedUntil(own);
  if (!since || !records.some((r) => own.some((o) => isSameMatch(o, r)))) return null;
  const events: { here: boolean; matches: Set<string> }[] = [];
  const byKey = new Map<string, (typeof events)[number]>();
  const later = records.filter((m) => m.result !== "bye" && isDay(m.date) && m.date > since);
  // Of two opponents at one event, one can have brought GEM's number of it, the other only day and name
  for (const m of [...later.filter((r) => r.gemEventId), ...later.filter((r) => !r.gemEventId)]) {
    const day = `${m.date}|${read(m).name}`;
    let event = byKey.get(m.gemEventId || day);
    if (!event) {
      event = { here: false, matches: new Set() };
      events.push(event);
      if (m.gemEventId) byKey.set(m.gemEventId, event);
    }
    if (!byKey.has(day)) byKey.set(day, event);
    event.here ||= own.some((o) => isSameEvent(o, m));
    event.matches.add(`${m.by}|${matchFingerprint(m)}`);
  }
  const missing = events.filter((e) => !e.here);
  if (missing.length === 0) return null;
  return { since, events: missing.length, matches: missing.reduce((sum, e) => sum + e.matches.size, 0) };
}
