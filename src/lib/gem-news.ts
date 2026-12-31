/**
 * What is new on GEM, compared with what the player has here. Without Firebase and without
 * the browser, so that it can be tested by itself; gem-update.ts does the rest.
 *
 * Nobody looks these matches over before they are saved. So by itself comes in only what is
 * clearly new, and everything else waits for the player.
 */
import type { MatchRecord } from "@/types";
import type { GemEvent } from "@/lib/gem-reader";
import { getDateOffset } from "@/lib/games/date";
import { parseExtensionJson } from "@/lib/gem-paste-import";
import { findCopies, planImport } from "@/lib/match-dedup";
import { computeDay2Boundary, isDay2Match } from "@/lib/stats";

type MatchDraft = Omit<MatchRecord, "id" | "createdAt">;

/** The newest events on GEM by their number, each as it looked the last time */
export type Seen = Record<string, string>;

/** Changes with everything that GEM can still add to an event: rounds while it is running, its
 *  day once it is over, the hero when a decklist comes in. */
const looksLike = (event: GemEvent) => `${event.matches.length}|${event.date}|${event.hero}`;

/**
 * Seen like this before. Whatever it brought is here, unless the player took it off, and then it
 * must not come back.
 */
export const isSeen = (event: GemEvent, seen: Seen) => seen[event.gemEventId] === looksLike(event);

/** Enough for some pages of GEM's history. A look stops at the first page without news. */
const KEPT = 60;

export function remember(events: GemEvent[], seen: Seen): Seen {
  const now = events.filter((e) => e.gemEventId).map((e) => [e.gemEventId, looksLike(e)] as const);
  // The ones that are still running are read last, and matter most
  const running = events.filter((e) => e.running).map((e) => e.gemEventId);
  const order = [...running, ...now.map(([id]) => id), ...Object.keys(seen)];
  const all: Seen = { ...seen, ...Object.fromEntries(now) };
  return Object.fromEntries([...new Set(order)].slice(0, KEPT).map((id) => [id, all[id]]));
}

/** GEM's events as matches to import, just as they come in through the import page. */
export function matchesOf(payload: object): MatchDraft[] {
  return parseExtensionJson(JSON.stringify(payload)).events.flatMap(({ matches }) => {
    const day2 = computeDay2Boundary(matches as MatchRecord[]);
    return day2 === null
      ? matches
      : matches.map((m) => (isDay2Match(m as MatchRecord, day2) ? { ...m, day2: true } : m));
  });
}

/** Whether all of these matches are here already */
export const allStored = (matches: MatchDraft[], stored: readonly MatchRecord[]) =>
  findCopies(stored, matches).size === matches.length;

export const isFromGem = (match: MatchRecord) => match.source !== "manual";

/**
 * The first day whose events are news. An older one that isn't here was left out, or reads
 * differently here. `lastRead` is the oldest day that the last look got to; before the first
 * look it's the newest day here that came from GEM.
 */
export function newsSince(stored: readonly MatchRecord[], lastRead?: string): string {
  if (lastRead || stored.length === 0) return lastRead ?? "";
  const days = stored.filter(isFromGem).map((m) => m.date);
  // Nothing from GEM yet: then no day is late enough, and the player looks it all over once
  return days.reduce((newest, day) => (day > newest ? day : newest), "") || "9999";
}

interface Offer {
  /** An event on GEM, as the matches it would bring */
  matches: MatchDraft[];
  /** The last look didn't see it like this. The others only tell which stored matches are theirs. */
  isUnseen: boolean;
  /** It's over, but its day couldn't be read. So its matches have today's date. */
  noDay?: boolean;
}

export interface Choice {
  /** Matches that aren't here, and with them the ones that are, because GEM may know something
   *  that they lack. Nothing if there's no news. */
  matches: MatchDraft[];
  /** The days of the events that aren't here and don't come in by themselves, "" if it's unknown */
  waiting: string[];
  /** How many of GEM's matches are here already */
  known: number;
}

/** GEM doesn't say on which day a running event began, and stores leave some open for weeks. */
const OPEN_FOR_DAYS = 30;

/**
 * What comes in by itself. An event waits for the player instead if it's older than what counts
 * as news, if its day couldn't be read, or if there are matches from around that day here that
 * GEM doesn't account for: they may be the same ones, logged by hand or by an old import, which
 * was a day off in the east. What the player deleted stays away.
 */
export function whatToImport(
  events: Offer[],
  stored: readonly MatchRecord[],
  deleted: readonly MatchRecord[],
  since: string,
): Choice {
  const all = events.flatMap((e) => e.matches);
  const copies = findCopies(stored, all);
  const gone = findCopies(
    deleted,
    all.filter((m) => !copies.has(m)),
  );
  const fromGem = new Set(copies.values());
  const unexplained = stored.filter((m) => !fromGem.has(m));
  const isClear = ({ date, dateGuessed }: MatchDraft) => {
    const [before, after] = [getDateOffset(date, -1), getDateOffset(date, 1)];
    // A running event may be any of these days. What has a number of its own from GEM is another one.
    const began = dateGuessed ? getDateOffset(date, -OPEN_FOR_DAYS) : before;
    return !unexplained.some((m) => m.date <= after && m.date >= (m.gemEventId ? before : began));
  };

  const waiting: string[] = [];
  const wanted = events.flatMap(({ matches, isUnseen, noDay }) => {
    if (!isUnseen || matches.length === 0) return [];
    const [{ date, dateGuessed }] = matches;
    const isNew = !noDay && (!!dateGuessed || date >= since);
    const here = matches.flatMap((m) => copies.get(m) ?? []);
    if (here.length > 0) {
      // Rounds that are missing: played since, or taken off long ago
      const goesOn = isNew || here.some((m) => m.dateGuessed);
      return matches.filter((m) => copies.has(m) || (goesOn && !gone.has(m)));
    }
    if (matches.some((m) => gone.has(m))) return [];
    if (isNew && isClear(matches[0])) return matches;
    // A running one is looked at again once it's over
    if (noDay) waiting.push("");
    else if (!dateGuessed) waiting.push(date);
    return [];
  });
  const { fresh, completions } = planImport(stored, wanted);
  return { matches: fresh.length + completions.length > 0 ? wanted : [], waiting, known: copies.size };
}
