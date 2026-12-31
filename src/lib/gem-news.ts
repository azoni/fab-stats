/**
 * What is new on GEM, compared with what the player has here. Without Firebase and without
 * the browser, so that it can be tested by itself; gem-update.ts does the rest.
 */
import type { MatchRecord } from "@/types";
import type { GemEvent } from "@/lib/gem-reader";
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
  const running = events.filter((e) => !e.date).map((e) => e.gemEventId);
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

/**
 * What to import: matches that aren't here, and with them the ones that are, because GEM may
 * know something that they lack. Without the matches the player deleted. Nothing if there's no news.
 */
export function whatToImport(
  matches: MatchDraft[],
  stored: readonly MatchRecord[],
  deleted: readonly MatchRecord[],
): MatchDraft[] {
  const copies = findCopies(stored, matches);
  const gone = findCopies(
    deleted,
    matches.filter((m) => !copies.has(m)),
  );
  const wanted = matches.filter((m) => !gone.has(m));
  const { fresh, completions } = planImport(stored, wanted);
  return fresh.length + completions.length > 0 ? wanted : [];
}
