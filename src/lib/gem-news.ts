/**
 * What is new on GEM, compared with what the player has here. Without Firebase and without
 * the browser, so that it can be tested by itself; gem-update.ts does the rest.
 *
 * Nobody looks these matches over before they are saved. So by itself comes in only what is
 * clearly new, everything else waits for the player, and what they once left out or took off
 * doesn't come back.
 */
import { MatchResult, type MatchRecord } from "@/types";
import { getDateOffset, getTodayDateStr } from "@/lib/games/date";
import { parseExtensionJson } from "@/lib/gem-paste-import";
import { findCopies, planImport } from "@/lib/match-dedup";
import { roundKey, splitNotes } from "@/lib/match-notes";

export type MatchDraft = Omit<MatchRecord, "id" | "createdAt">;

/** GEM's events as matches to import, just as they come in through the import page. */
export const matchesOf = (payload: object): MatchDraft[] =>
  parseExtensionJson(JSON.stringify(payload)).events.flatMap((event) => event.matches);

/** An event on GEM, as the matches that it would bring here */
export interface Offer {
  /** GEM's number of the event */
  id: string;
  /** Its rounds that have a result, at least one */
  matches: MatchDraft[];
  /** It's over, but its day couldn't be read. So its matches have today's date. */
  noDay?: boolean;
}

// ── What a look has seen ────────────────────────────────────────

/** The newest events on GEM by their number, each as it looked the last time */
export type Seen = Record<string, string>;

/** What earlier looks have left behind. Nothing of it before the first one. */
export interface LastLook {
  seen?: Seen;
  /** From this day on, `seen` had everything on GEM. "" for the whole history. */
  knownSince?: string;
}

const roundOf = (match: MatchDraft) => splitNotes(match.notes).round.replace(/^Round /, "");

/** Changes with everything that GEM can still add to an event: rounds while it is running, its
 *  day once it is over, the hero when a decklist comes in. */
function looksLike(matches: MatchDraft[]): string {
  const [{ date, dateGuessed, heroPlayed }] = matches;
  return [matches.map(roundOf).join(), dateGuessed ? "" : date, heroPlayed].join("|");
}

/** "" while it was still running */
const dayIn = (look: string) => look.split("|")[1];

export const isSeen = ({ id, matches }: Offer, seen: Seen) => seen[id] === looksLike(matches);

/** The rounds that weren't there yet when the event looked like this. */
function roundsSince(look: string, matches: MatchDraft[]): MatchDraft[] {
  const known = look.split("|")[0].split(",");
  return matches.filter((m) => {
    const i = known.indexOf(roundOf(m));
    if (i >= 0) known.splice(i, 1);
    return i < 0;
  });
}

/** Enough for some pages of GEM's history. A look stops at the first page without news. */
const KEPT = 100;

export function remember(events: Offer[], seen: Seen): Seen {
  const now = events.filter((e) => e.id).map((e) => [e.id, looksLike(e.matches)] as const);
  const dayOf = (look: string) => dayIn(look) || "9999";
  const all = Object.entries<string>({ ...seen, ...Object.fromEntries(now) });
  return Object.fromEntries(all.sort(([, a], [, b]) => dayOf(b).localeCompare(dayOf(a))).slice(0, KEPT));
}

/**
 * From which day on `seen` has everything that a look found on GEM. What turns up there later
 * is new, whenever it was played. "" if the look got to the end of the history.
 */
export function readBackTo(events: Offer[], seen: Seen, toTheEnd: boolean): string | undefined {
  const kept = events.filter((e) => e.id in seen);
  if (toTheEnd && kept.length === events.length) return "";
  const [oldest] = kept.flatMap(({ matches: [m] }) => (m.dateGuessed ? [] : m.date)).sort();
  // That day may go on on the next page
  return oldest && getDateOffset(oldest, 1);
}

/** GEM doesn't say on which day a running event began, and stores leave some open for weeks. */
const OPEN_FOR_DAYS = 30;

/** Events that were running at the last look and aren't among those that GEM has shown so far. They
 *  are over then, and GEM lists them under their first day, which can be pages away. */
export const movedAway = (seen: Seen, shown: string[]) =>
  Object.keys(seen).filter((id) => dayIn(seen[id]) === "" && !shown.includes(id));

/** How far to read back for the ones of them that are here. "9999" if none is, or not since long. */
export function searchBackTo(moved: string[], stored: readonly MatchRecord[]): string {
  const recent = getDateOffset(getTodayDateStr(), -2 * OPEN_FOR_DAYS);
  const cameIn = stored.flatMap(({ date, dateGuessed, gemEventId = "" }) =>
    dateGuessed && date > recent && moved.includes(gemEventId) ? date : [],
  );
  return cameIn.length > 0 ? getDateOffset(cameIn.sort()[0], -OPEN_FOR_DAYS) : "9999";
}

// ── What comes in ───────────────────────────────────────────────

/** Whether all of these matches are here already */
export const allStored = (matches: MatchDraft[], stored: readonly MatchRecord[]) =>
  findCopies(stored, matches).size === matches.length;

export const isFromGem = (match: MatchRecord) => match.source !== "manual";

/**
 * The first day whose events are news. An older one that isn't here was left out, or reads
 * differently here. Before the first look it's the newest day here that came from GEM.
 */
export function newsSince(stored: readonly MatchRecord[], { seen = {}, knownSince }: LastLook): string {
  if (knownSince !== undefined) return knownSince;
  const newest = stored.filter(isFromGem).reduce((day, m) => (m.date > day ? m.date : day), "");
  // Nothing from GEM: a newcomer gets everything. If there's something else here, or was once, then
  // no day is late enough, and the player looks it all over.
  const isNewcomer = stored.length === 0 && Object.keys(seen).length === 0;
  return newest || (isNewcomer ? "" : "9999");
}

/** Whether nobody else can have this match in their history. Two players can both have a bye in the
 *  same round, and both lose to the winner of a cut. */
const isOnlyMine = ({ result, notes }: MatchDraft) =>
  result !== MatchResult.Bye && /^\d+$/.test(roundKey(splitNotes(notes).round));

export interface Choice {
  /** Matches that aren't here, and with them the ones that are, because GEM may know something
   *  that they lack. Nothing if there's no news. */
  matches: MatchDraft[];
  /** Events that aren't here, or not all of them, and don't come in by themselves */
  waiting: Offer[];
  /** Running events that may be here already. The next look decides again. */
  unclear: Offer[];
  /** How many of GEM's matches are here already, and in nobody else's history. Without any, it may
   *  be another player's. */
  known: number;
}

/**
 * What comes in by itself. An event waits for the player instead if it's older than what counts
 * as news, if its day couldn't be read, or if there are matches from that time here that GEM
 * doesn't account for: they may be the same ones, logged by hand or by an old import, which was a
 * day off in the east. So does an event that is here without some of its rounds, if they can't
 * have been played since.
 *
 * What an earlier look has seen and isn't here now was left out or taken off, and stays away.
 * So does what is in the recycle bin (`deleted`).
 */
export function whatToImport(
  events: Offer[],
  stored: readonly MatchRecord[],
  deleted: readonly MatchRecord[],
  lastLook: LastLook = {},
): Choice {
  const { seen = {} } = lastLook;
  const since = newsSince(stored, lastLook);
  const all = events.flatMap((e) => e.matches);
  const copies = findCopies(stored, all);
  const gone = findCopies(
    deleted,
    all.filter((m) => !copies.has(m)),
  );
  const fromGem = new Set(copies.values());
  const tomorrow = getDateOffset(getTodayDateStr(), 1);
  const unexplained = stored.filter((m) => !fromGem.has(m) && m.date <= tomorrow);
  /** Whether none of those can be from this event, which began on that day at the earliest: nobody
   *  knows how long it went on. With another number from GEM it's another event, unless both are
   *  from the same days. */
  const isClear = ({ id, matches: [{ date }] }: Offer, began: string) =>
    !unexplained.some((m) =>
      m.gemEventId && m.gemEventId !== id
        ? m.date >= getDateOffset(date, -1) && m.date <= getDateOffset(date, 1)
        : m.date >= began,
    );

  const waiting: Offer[] = [];
  const unclear: Offer[] = [];
  const wanted = events.flatMap((event) => {
    if (isSeen(event, seen)) return [];
    const { id, matches, noDay } = event;
    const [{ date, dateGuessed }] = matches;
    const look: string | undefined = seen[id];
    const isOld = !dateGuessed && date < since;
    const missing = matches.filter((m) => !copies.has(m) && !gone.has(m));

    const here = matches.flatMap((m) => copies.get(m) ?? []);
    if (here.length === 0) {
      if (look !== undefined || missing.length < matches.length) return [];
      const isRunning = !!dateGuessed && !noDay;
      const began = getDateOffset(date, isRunning ? -OPEN_FOR_DAYS : -1);
      if (!isOld && !noDay && isClear(event, began)) return matches;
      (isRunning ? unclear : waiting).push(event);
      return [];
    }

    // Rounds that can't have been there when the others came in
    const cameInRunning = here.some((m) => m.dateGuessed);
    const last = matches.findLastIndex((m) => copies.has(m));
    const later = look !== undefined ? roundsSince(look, matches) : cameInRunning ? matches.slice(last + 1) : [];
    const next = missing.filter((m) => later.includes(m));
    const [firstDay] = here.map((m) => m.date).sort();
    const comesIn = next.length === 0 || isClear(event, getDateOffset(firstDay, -1));
    const isHalf = look === undefined && !isOld && next.length < missing.length;
    if (!comesIn || isHalf) waiting.push(event);
    return matches.filter((m) => copies.has(m) || (comesIn && next.includes(m)));
  });
  const { fresh, completions } = planImport(stored, wanted);
  return {
    matches: fresh.length + completions.length > 0 ? wanted : [],
    waiting,
    unclear,
    known: [...copies.keys()].filter(isOnlyMine).length,
  };
}

// ── What the player decides ─────────────────────────────────────

/** Events that wait for the player: GEM's number and the day, or an earlier one if it's unknown */
export type Waiting = Record<string, string>;

/**
 * The player has decided about these events on the import page: what they don't save of them
 * doesn't come in by itself later, and none of them waits any more.
 */
export function afterReview<M extends { seen?: Seen; waiting?: Waiting }>(memory: M, events: MatchDraft[][]): M {
  // Pasted text comes without GEM's numbers
  const reviewed = events.flatMap((matches) => {
    const id = matches[0]?.gemEventId;
    return id ? [{ id, matches }] : [];
  });
  const seen = remember(reviewed, memory.seen ?? {});
  const waiting = Object.entries(memory.waiting ?? {}).filter(([id]) => !reviewed.some((e) => e.id === id));
  return { ...memory, seen, waiting: waiting.length > 0 ? Object.fromEntries(waiting) : undefined };
}
