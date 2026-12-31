import type {
  MatchRecord,
  HeroStats,
  MatchupRecord,
  OverallStats,
  StreakInfo,
  OpponentStats,
  TrendDataPoint,
  VenueStats,
  EventTypeStats,
  EventStats,
} from "@/types";
import { MatchResult } from "@/types";
import { localDate } from "@/lib/constants";
import {
  MAJOR_EVENT_TYPES,
  classifyCompetitiveEvent,
  guessEventTypeFromNotes,
  refineEventType,
} from "@/lib/event-classification";
import { groupByOpponent, normalizeOpponentName } from "@/lib/opponent-groups";
import { splitNotes } from "@/lib/match-notes";
import { cutFinish, FINISH_LABEL, type Finish } from "@/lib/placements";
import { finishScore, shortEventName, type BigFinish, type Result } from "@/lib/big-finishes";
import { normalizeVenueName } from "@/lib/venue-normalize";

export { normalizeOpponentName, MAJOR_EVENT_TYPES, guessEventTypeFromNotes, refineEventType };

export const FORMAT_SHORT: Record<string, string> = {
  "Classic Constructed": "CC",
  "Blitz": "Blitz",
  "Living Legend": "LL",
  "Draft": "Draft",
  "Sealed": "Sealed",
  "Clash": "Clash",
  "Ultimate Pit Fight": "UPF",
  "Silver Age": "SA",
  "Golden Age": "GA",
  "Other": "Other",
};

export function formatShortLabel(format?: string): string {
  if (!format) return "";
  return FORMAT_SHORT[format] || format;
}

/** Count wins/losses/draws in a single pass over a match array. */
function countResults(matches: Pick<MatchRecord, "result">[]): { wins: number; losses: number; draws: number; byes: number } {
  let wins = 0, losses = 0, draws = 0, byes = 0;
  for (const m of matches) {
    switch (m.result) {
      case MatchResult.Win: wins++; break;
      case MatchResult.Loss: losses++; break;
      case MatchResult.Draw: draws++; break;
      case MatchResult.Bye: byes++; break;
    }
  }
  return { wins, losses, draws, byes };
}

// ── Per-string derivation caches ──
// Match records are re-derived on every pass and inside every sort comparator
// (a 2,000-match dashboard render ran ~300k regex tests and ~200k Date
// allocations). These caches key on the STRING inputs, not the match object,
// so they are pure and immune to in-place edits; they are bounded so a long
// session cannot grow them without limit.
const CACHE_LIMIT = 50_000;
const dateMsCache = new Map<string, number>();
const roundCache = new Map<string, number>();
const eventTypeCache = new Map<string, string>();
const venueCache = new Map<string, string>();

function cacheSet<K, V>(cache: Map<K, V>, key: K, value: V): V {
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, value);
  return value;
}

/** `new Date(str).getTime()` with memoization — identical value, no allocation. */
export function dateMs(str: string | undefined | null): number {
  const key = str ?? "";
  const hit = dateMsCache.get(key);
  if (hit !== undefined) return hit;
  return cacheSet(dateMsCache, key, new Date(key).getTime());
}

/** What makes matches one event: the same name, day and venue. */
function eventKey(match: MatchRecord): string {
  return `${getEventName(match)}|${match.date}|${(match.venue || "").trim().toLowerCase()}`;
}

/** Where a match comes within its event. GEM often doesn't number the rounds of the cut;
 *  whoever loses there is out, so that match comes last. */
function placeInEvent(match: MatchRecord): number {
  const round = getRoundNumber(match);
  const lost = match.result === MatchResult.Loss || match.result === MatchResult.Draw;
  return round === UNNUMBERED_CUT && lost ? round + 0.5 : round;
}

/**
 * The matches in the order they were played, oldest first. All rounds of an event share
 * one date, and one day in nine has two events on it, so anything about streaks has to
 * keep those apart. Nothing says which of the two came first; the one saved first does.
 */
export function inOrderPlayed<T extends MatchRecord>(matches: T[]): T[] {
  const rows = matches.map((match) => ({
    match,
    day: dateMs(match.date) || 0,
    event: eventKey(match),
    place: placeInEvent(match),
    saved: dateMs(match.createdAt) || 0,
  }));
  const firstSaved = new Map<string, number>();
  for (const { event, saved } of rows) firstSaved.set(event, Math.min(firstSaved.get(event) ?? saved, saved));
  rows.sort((a, b) =>
    a.day - b.day
    || firstSaved.get(a.event)! - firstSaved.get(b.event)!
    || compareText(a.event, b.event)
    || a.place - b.place
    || a.saved - b.saved
    || compareText(a.match.id, b.match.id));
  return rows.map((row) => row.match);
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function computeOverallStats(matches: MatchRecord[]): OverallStats {
  const sorted = inOrderPlayed(matches);
  const { wins: totalWins, losses: totalLosses, draws: totalDraws, byes: totalByes } = countResults(sorted);
  const totalMatches = totalWins + totalLosses + totalDraws;
  const overallWinRate = totalMatches > 0 ? (totalWins / totalMatches) * 100 : 0;

  return {
    totalMatches,
    totalWins,
    totalLosses,
    totalDraws,
    totalByes,
    overallWinRate,
    streaks: computeStreaks(sorted),
  };
}

export function computeHeroStats(matches: MatchRecord[], splitByFormat = false): HeroStats[] {
  const heroMap = new Map<string, MatchRecord[]>();

  for (const match of matches) {
    const key = splitByFormat ? `${match.heroPlayed}::${match.format}` : match.heroPlayed;
    const existing = heroMap.get(key) ?? [];
    existing.push(match);
    heroMap.set(key, existing);
  }

  return Array.from(heroMap.entries())
    .map(([key, heroMatches]) => {
      const [heroName, format] = splitByFormat ? key.split("::") : [key, undefined];
      const { wins, losses, draws } = countResults(heroMatches);
      const played = wins + losses + draws;

      return {
        heroName,
        format,
        totalMatches: played,
        wins,
        losses,
        draws,
        winRate: played > 0 ? (wins / played) * 100 : 0,
        matchups: computeMatchups(heroMatches),
      };
    })
    .sort((a, b) => b.totalMatches - a.totalMatches);
}

function computeMatchups(heroMatches: MatchRecord[]): MatchupRecord[] {
  const oppMap = new Map<string, MatchRecord[]>();

  for (const match of heroMatches) {
    const opp = match.opponentHero || "Unknown";
    const existing = oppMap.get(opp) ?? [];
    existing.push(match);
    oppMap.set(opp, existing);
  }

  return Array.from(oppMap.entries())
    .map(([opponentHero, matchupMatches]) => {
      const { wins, losses, draws } = countResults(matchupMatches);
      const played = wins + losses + draws;

      return {
        opponentHero,
        totalMatches: played,
        wins,
        losses,
        draws,
        winRate: played > 0 ? (wins / played) * 100 : 0,
      };
    })
    .sort((a, b) => b.totalMatches - a.totalMatches);
}

export function computeStreaks(sortedMatches: MatchRecord[]): StreakInfo {
  if (sortedMatches.length === 0) {
    return { currentStreak: null, longestWinStreak: 0, longestLossStreak: 0 };
  }

  let longestWinStreak = 0;
  let longestLossStreak = 0;
  let currentWinStreak = 0;
  let currentLossStreak = 0;

  for (const match of sortedMatches) {
    if (match.result === MatchResult.Win) {
      currentWinStreak++;
      currentLossStreak = 0;
      longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
    } else if (match.result === MatchResult.Loss) {
      currentLossStreak++;
      currentWinStreak = 0;
      longestLossStreak = Math.max(longestLossStreak, currentLossStreak);
    } else if (match.result === MatchResult.Bye) {
      // Byes are skipped — they don't break or extend streaks
    } else {
      // Draws break streaks
      currentWinStreak = 0;
      currentLossStreak = 0;
    }
  }

  const lastMatch = sortedMatches[sortedMatches.length - 1];
  let currentStreak: StreakInfo["currentStreak"] = null;
  if (currentWinStreak > 0) {
    currentStreak = { type: MatchResult.Win, count: currentWinStreak };
  } else if (currentLossStreak > 0) {
    currentStreak = { type: MatchResult.Loss, count: currentLossStreak };
  } else if (lastMatch.result === MatchResult.Draw) {
    currentStreak = null;
  }

  return { currentStreak, longestWinStreak, longestLossStreak };
}

export function computeOpponentStats(matches: MatchRecord[]): OpponentStats[] {
  return groupByOpponent(matches)
    .map(({ name: opponentName, matches: oppMatches }) => {
      const { wins, losses, draws } = countResults(oppMatches);
      const heroesPlayed = [...new Set(oppMatches.map((m) => m.heroPlayed))];
      const opponentHeroes = [...new Set(oppMatches.map((m) => m.opponentHero))];

      return {
        opponentName,
        totalMatches: oppMatches.length,
        wins,
        losses,
        draws,
        winRate: oppMatches.length > 0 ? (wins / oppMatches.length) * 100 : 0,
        heroesPlayed,
        opponentHeroes,
        matches: inOrderPlayed(oppMatches).reverse(),
      };
    })
    .sort((a, b) => b.totalMatches - a.totalMatches);
}

export function computeTrends(
  matches: MatchRecord[],
  granularity: "weekly" | "monthly" = "weekly"
): TrendDataPoint[] {
  const sorted = inOrderPlayed(matches);

  if (sorted.length === 0) return [];

  const groups = new Map<string, MatchRecord[]>();

  for (const match of sorted) {
    const d = localDate(match.date);
    if (Number.isNaN(d.getTime())) continue;
    if (granularity === "weekly") d.setDate(d.getDate() - d.getDay()); // the Sunday before
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const key = granularity === "weekly" ? `${month}-${String(d.getDate()).padStart(2, "0")}` : month;
    const existing = groups.get(key) ?? [];
    existing.push(match);
    groups.set(key, existing);
  }

  return Array.from(groups.entries()).map(([label, groupMatches]) => {
    const { wins, losses, draws } = countResults(groupMatches);
    const played = wins + losses + draws;
    return {
      label,
      matches: played,
      wins,
      losses,
      draws,
      winRate: played > 0 ? (wins / played) * 100 : 0,
    };
  });
}

export function computeRollingWinRate(
  matches: MatchRecord[],
  windowSize: number = 10
): { index: number; winRate: number; date: string }[] {
  if (windowSize <= 0) return [];

  const sorted = inOrderPlayed(matches.filter((m) => m.result !== MatchResult.Bye));

  const results: { index: number; winRate: number; date: string }[] = [];
  let windowWins = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].result === MatchResult.Win) windowWins++;
    if (i >= windowSize && sorted[i - windowSize].result === MatchResult.Win) windowWins--;
    if (i >= windowSize - 1) {
      results.push({
        index: i,
        winRate: (windowWins / windowSize) * 100,
        date: sorted[i].date,
      });
    }
  }

  return results;
}

export function getEventType(match: Pick<MatchRecord, "eventType" | "eventTypeOverride" | "notes">): string {
  if (match.eventTypeOverride) return match.eventTypeOverride;
  // Pure function of (eventType, notes) — up to ~18 regex tests per call and
  // invoked per match per pass, so memoize on those two strings.
  const key = `${match.eventType ?? ""}\u0000${match.notes ?? ""}`;
  const hit = eventTypeCache.get(key);
  if (hit !== undefined) return hit;
  return cacheSet(eventTypeCache, key, computeEventType(match.eventType, match.notes));
}

function computeEventType(eventType: string | undefined, notes: string | undefined): string {
  const eventName = splitNotes(notes).event;
  if (eventType) return refineEventType(eventType, eventName);
  if (notes) return guessEventTypeFromNotes(notes);
  return "Other";
}

/** Like getEventType, but a side event at a major counts as being at that major.
 *  For "Attend a Calling", which someone playing only side events there did. */
export function getAttendedEventType(match: MatchRecord): string {
  const type = getEventType(match);
  if (type !== "On Demand" || match.eventTypeOverride) return type;
  return classifyCompetitiveEvent(splitNotes(match.notes).event.toLowerCase()) ?? type;
}

/** GEM took its "Rated" mark off every event, past ones included, when it retired
 *  ELO on 2026-09-29 (New Zealand time, so from the 28th in UTC). Matches imported
 *  since then never carry it, whatever the date of the event. */
const RATED_MARK_REMOVED = "2026-09-28";

/** The kinds of event GEM still marked as Rated in its last season. */
const RATED_EVENT_TYPES: ReadonlySet<string> = new Set([
  ...MAJOR_EVENT_TYPES,
  "Road to Nationals",
  "ProQuest",
  "Showdown",
]);

/** Whether a match counts as rated: GEM's own mark, or the kind of event when the
 *  import couldn't carry the mark, because it came after GEM dropped it or from a CSV
 *  file, which never had it. Never for hand-entered matches, which can name any event
 *  type. */
export function isRatedMatch(match: MatchRecord): boolean {
  if (match.rated) return true;
  if (match.source === "manual") return false;
  if (match.source !== "csv" && !(match.createdAt >= RATED_MARK_REMOVED)) return false;
  return RATED_EVENT_TYPES.has(getEventType(match));
}

/** A match's display venue, or "Unknown" when none is stored or the text can't be a place.
 *  Shared by everything that shows, counts or filters venues. */
export function getMatchVenue(match: MatchRecord): string {
  if (!match.venue) return "Unknown";
  let cleaned = venueCache.get(match.venue);
  if (cleaned === undefined) cleaned = cacheSet(venueCache, match.venue, normalizeVenueName(match.venue));
  return cleaned || "Unknown";
}

/** Distinct real venues across the given matches, sorted by match count (desc).
 *  Excludes "Unknown". Used to populate venue-filter dropdowns consistently. */
export function getVenueOptions(matches: MatchRecord[]): string[] {
  const counts = new Map<string, number>();
  for (const m of matches) {
    const v = getMatchVenue(m);
    if (v === "Unknown") continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

export function computeEventTypeStats(matches: MatchRecord[]): EventTypeStats[] {
  const map = new Map<string, MatchRecord[]>();

  for (const match of matches) {
    const et = getEventType(match);
    const existing = map.get(et) ?? [];
    existing.push(match);
    map.set(et, existing);
  }

  return Array.from(map.entries())
    .map(([eventType, group]) => {
      const { wins, losses, draws } = countResults(group);
      const played = wins + losses + draws;
      return {
        eventType,
        totalMatches: played,
        wins,
        losses,
        draws,
        winRate: played > 0 ? (wins / played) * 100 : 0,
      };
    })
    .sort((a, b) => b.totalMatches - a.totalMatches);
}

export function computeVenueStats(matches: MatchRecord[]): VenueStats[] {
  const map = new Map<string, MatchRecord[]>();

  for (const match of matches) {
    const v = getMatchVenue(match);
    const existing = map.get(v) ?? [];
    existing.push(match);
    map.set(v, existing);
  }

  return Array.from(map.entries())
    .map(([venue, group]) => {
      const { wins, losses, draws } = countResults(group);
      const played = wins + losses + draws;
      return {
        venue,
        totalMatches: played,
        wins,
        losses,
        draws,
        winRate: played > 0 ? (wins / played) * 100 : 0,
      };
    })
    .sort((a, b) => b.totalMatches - a.totalMatches);
}

/** Event types that count as a competitive tournament for analytics purposes,
 *  even when the imported `rated` flag is missing/false (e.g. Silver Age
 *  ProQuests sometimes lack the metadata line on import). */
const TOURNAMENT_EVENT_TYPES = new Set([
  "Worlds",
  "Path to Pro Tour",
  "Pro Tour",
  "The Calling",
  "Nationals",
  "Battle Hardened",
  "Battlegrounds",
  "Showdown",
  "Road to Nationals",
  "ProQuest",
  "Championship",
  "Super Armory",
  "Skirmish",
]);

export function isTournamentEvent(event: { rated?: boolean; eventType?: string }): boolean {
  if (event.rated) return true;
  return !!event.eventType && TOURNAMENT_EVENT_TYPES.has(event.eventType);
}

export function computeBestFinish(
  eventStats: EventStats[],
): { label: string; eventName: string; eventDate: string; hero?: string } | null {
  const best = eventStats
    .map((event) => ({ event, type: eventFinish(event) }))
    .filter((f): f is { event: EventStats; type: Finish } => f.type !== null)
    .map((f) => ({ ...f, score: finishScore(f.type, finishEventType(f.event)) }))
    .sort((a, b) => b.score - a.score || dateMs(b.event.eventDate) - dateMs(a.event.eventDate))[0];
  if (!best) return null;
  const { eventName, eventDate, matches } = best.event;
  return { label: FINISH_LABEL[best.type], eventName, eventDate, hero: mostPlayedHero(matches) };
}

/** The hero of an event, without the rounds where nobody knows */
function mostPlayedHero(matches: MatchRecord[]): string | undefined {
  const counts = new Map<string, number>();
  for (const { heroPlayed } of matches)
    if (heroPlayed && heroPlayed !== "Unknown") counts.set(heroPlayed, (counts.get(heroPlayed) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export interface PlayoffFinish {
  type: Finish;
  eventName: string;
  eventDate: string;
  format: string;
  eventType: string;
  hero?: string;
}

/** The finish of one event as every page shows it: how far the player got in the cut,
 *  or a win at a Skirmish that was too small for one. */
export function eventFinish(event: { eventType?: string; matches: Pick<MatchRecord, "notes" | "result">[] }): Finish | null {
  const finish = cutFinish(event.matches);
  if (finish || event.eventType !== "Skirmish") return finish;
  const { wins, losses } = countResults(event.matches);
  return wins > 0 && losses === 0 ? "champion" : null;
}

/** What kind of event a finish counts for. Trusts the type from computeEventStats, which already
 *  applied eventTypeOverride and refineEventType: refining it again would undo overrides. */
function finishEventType({ eventType = "Other", rated }: Pick<EventStats, "eventType" | "rated">): string {
  // A Top 8 at an event without a cut of its own gets a marble icon, and so does one at an
  // unrated event with the name of a major
  const isSmall = eventType === "Armory" || eventType === "Pre-Release" || eventType === "On Demand";
  return isSmall || (MAJOR_EVENT_TYPES.has(eventType) && !rated) ? "Other" : eventType;
}

export function computePlayoffFinishes(eventStats: EventStats[]): PlayoffFinish[] {
  const finishes: PlayoffFinish[] = [];

  for (const event of eventStats) {
    const type = eventFinish(event);
    if (!type) continue;
    finishes.push({
      type,
      eventName: event.eventName,
      eventDate: event.eventDate,
      format: event.format,
      eventType: finishEventType(event),
      hero: event.matches[0]?.heroPlayed,
    });
  }

  return finishes.sort((a, b) => dateMs(b.eventDate) - dateMs(a.eventDate));
}

/** Every result and how much it counts, the biggest first. `isBig` tells which ones are worth a
 *  celebration. At a major, playing on the second day is a result, too. */
export function computeBigFinishes(eventStats: EventStats[]): BigFinish[] {
  return eventStats
    .flatMap((event) => {
      const eventType = finishEventType(event);
      const madeDay2 = MAJOR_EVENT_TYPES.has(eventType) && event.matches.some((m) => m.day2);
      const result: Result | null = eventFinish(event) ?? (madeDay2 ? "day2" : null);
      if (!result) return [];
      const { eventName, eventDate, format, matches, wins, losses, draws } = event;
      return {
        result,
        eventType,
        event: shortEventName(eventType, eventName),
        eventName,
        date: eventDate,
        format,
        hero: mostPlayedHero(matches),
        wins,
        losses,
        draws,
        score: finishScore(result, eventType),
      };
    })
    .sort((a, b) => b.score - a.score || dateMs(b.date) - dateMs(a.date));
}

export interface MinorEventFinish {
  type: "undefeated" | Finish;
  eventName: string;
  eventDate: string;
  format: string;
  eventType: string;
  hero?: string;
}

const MINOR_EVENT_TYPES = new Set(["Armory", "Super Armory", "Skirmish", "Road to Nationals", "ProQuest", "Showdown"]);

export function computeMinorEventFinishes(eventStats: EventStats[]): MinorEventFinish[] {
  const finishes: MinorEventFinish[] = [];

  for (const event of eventStats) {
    const eventType = event.eventType || "Other";
    if (!MINOR_EVENT_TYPES.has(eventType)) continue;
    // Armories rarely have a cut: there it's about going undefeated
    const undefeated = event.wins > 0 && event.losses === 0 ? "undefeated" : null;
    const type = eventType === "Armory" ? undefeated : eventFinish(event);
    if (!type) continue;
    finishes.push({
      type,
      eventName: event.eventName,
      eventDate: event.eventDate,
      format: event.format,
      eventType,
      hero: event.matches[0]?.heroPlayed,
    });
  }

  return finishes.sort((a, b) => dateMs(b.eventDate) - dateMs(a.eventDate));
}

export function getEventName(match: MatchRecord): string {
  return splitNotes(match.notes).event || `${match.date} - ${match.format}`;
}

export function getRoundNumber(match: MatchRecord): number {
  if (!match.notes) return 0;
  // Pure function of the notes string; called twice per comparison in every
  // chronological sort, so memoize.
  const hit = roundCache.get(match.notes);
  if (hit !== undefined) return hit;
  return cacheSet(roundCache, match.notes, computeRoundNumber(match.notes));
}

/** A round of the cut that carries no number ("Playoff"): after Swiss, before "Round P1". */
const UNNUMBERED_CUT = 1000;

function computeRoundNumber(notes: string): number {
  // Only the round part when there is one: an event can be called "Round 9 Games"
  const round = splitNotes(notes).round || notes;
  // Handle "Round P{N}" for playoff rounds — sort after swiss rounds
  const playoffMatch = round.match(/Round\s+P(\d+)/i);
  if (playoffMatch) return 1000 + parseInt(playoffMatch[1], 10);
  const roundMatch = round.match(/Round\s+(\d+)/i);
  if (roundMatch) return parseInt(roundMatch[1], 10);
  // Descriptive playoff labels sort after swiss
  if (/Playoff|Skirmish/i.test(round)) return UNNUMBERED_CUT;
  if (/Quarter|Top\s*8/i.test(round)) return 1001;
  if (/Semi|Top\s*4/i.test(round)) return 1002;
  if (/Finals?(?:\s|$|\|)/i.test(round)) return 1003;
  return 0;
}

/** Above this many swiss rounds, an event is assumed to span two days.
 *  GEM continues swiss numbering across days (no reset), so a round-11 match
 *  means the player advanced to day two. */
export const DAY2_SWISS_THRESHOLD = 10;

/** Default round at which day two begins. FaB majors (Callings, Battle Hardened,
 *  Pro Tours) play 8 swiss rounds on day one, so day two starts at round 9.
 *  This is only a default — it's editable per-event on import and in the editor. */
export const DAY2_START_ROUND = 9;

/**
 * Returns the round number (getRoundNumber value) at which day two begins for
 * an event, or null if the event is single-day. Day one of a FaB major is
 * 8 swiss rounds, so day two starts at round 9. Playoff rounds
 * (getRoundNumber >= 1000) always exceed the swiss boundary, so they fall into
 * day two automatically.
 *
 * Edge cases: an event with a Top 8 but <=10 swiss rounds is a normal one-day
 * event (returns null). Events with no parseable rounds return null (no false
 * positives). The boundary is format-agnostic, so multi-format days split
 * correctly.
 */
export function computeDay2Boundary(eventMatches: MatchRecord[]): number | null {
  const rounds = eventMatches.map(getRoundNumber).filter((r) => r > 0);
  if (rounds.length === 0) return null;
  const swiss = rounds.filter((r) => r < 1000);
  const maxSwiss = swiss.length ? Math.max(...swiss) : 0;
  if (maxSwiss <= DAY2_SWISS_THRESHOLD) return null;
  // Day one is 8 swiss rounds for FaB majors → day two starts at round 9
  // (clamped to the data so it never exceeds the rounds actually played).
  return Math.min(DAY2_START_ROUND, maxSwiss);
}

/** A match belongs to day two when its round is at or past the boundary.
 *  Single source of truth shared by import, the event editor, and backfill. */
export function isDay2Match(match: MatchRecord, boundary: number): boolean {
  return getRoundNumber(match) >= boundary;
}

/** Whether an event is substantial enough to plausibly span two days — used to
 *  decide whether to offer a manual "Mark Day 2" opt-in for events that didn't
 *  auto-detect (<=10 swiss rounds). Tiny armories (<=5 matches) are excluded. */
export function couldBeDay2(eventMatches: MatchRecord[]): boolean {
  if (eventMatches.length < 6) return false;
  return eventMatches.some((m) => getRoundNumber(m) > 0);
}

/** Sensible default day-two start round when a user manually opts in for an
 *  event that didn't auto-detect. If the event has a playoff cut, day two
 *  defaults to the cut; otherwise the back half of swiss. */
export function suggestedManualDay2Round(eventMatches: MatchRecord[]): number {
  const rounds = eventMatches.map(getRoundNumber).filter((r) => r > 0);
  const swiss = rounds.filter((r) => r < 1000);
  const maxSwiss = swiss.length ? Math.max(...swiss) : 0;
  const hasPlayoff = rounds.some((r) => r >= 1000);
  if (hasPlayoff) return Math.max(2, maxSwiss + 1); // day two = the cut
  // Standard FaB day one is 8 swiss rounds → default to round 9 when the event
  // is long enough; fall back to the back half of swiss for shorter events.
  if (maxSwiss >= DAY2_START_ROUND) return DAY2_START_ROUND;
  return Math.max(2, Math.ceil(maxSwiss / 2) + 1);
}

/** Marks the matches of day two that nobody has marked: in events from before imports did that, and
 *  in those that come in round by round, where the first ones can't know how long it gets. */
function withDay2(matches: MatchRecord[]): MatchRecord[] {
  const marked = matches.filter((m) => m.day2).map(getRoundNumber).filter((round) => round > 0);
  const isOpen = matches.every((m) => m.day2 === undefined);
  const start = isOpen ? computeDay2Boundary(matches) : marked.length > 0 ? Math.min(...marked) : null;
  if (start === null) return matches;
  return matches.map((m) => (m.day2 === undefined && isDay2Match(m, start) ? { ...m, day2: true } : m));
}

export function computeEventStats(matches: MatchRecord[]): EventStats[] {
  const map = new Map<string, MatchRecord[]>();

  for (const match of matches) {
    // Named events (from GEM import) go by name, day and venue, so editing the format
    // of individual rounds doesn't split one. Unnamed events (manual entry) carry the
    // format in the name they are given.
    const key = eventKey(match);
    const existing = map.get(key) ?? [];
    existing.push(match);
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((group) => {
      const eventName = getEventName(group[0]);
      const sorted = [...group].sort((a, b) => placeInEvent(a) - placeInEvent(b));
      const first = sorted[0];
      const { wins, losses, draws } = countResults(group);

      // Compute unique formats — ordered by first appearance in sorted rounds
      const seen = new Set<string>();
      const formats: string[] = [];
      for (const m of sorted) {
        if (!seen.has(m.format)) {
          seen.add(m.format);
          formats.push(m.format);
        }
      }

      const played = wins + losses + draws;
      return {
        eventName,
        eventDate: first.date,
        format: formats[0],
        formats,
        venue: getMatchVenue(first),
        eventType: getEventType(first),
        rated: isRatedMatch(first),
        totalMatches: played,
        wins,
        losses,
        draws,
        winRate: played > 0 ? (wins / played) * 100 : 0,
        matches: withDay2(sorted),
      };
    })
    .sort((a, b) => dateMs(b.eventDate) - dateMs(a.eventDate));
}

export interface HerolessEvent {
  eventName: string;
  eventDate: string;
  format: string;
  wins: number;
  losses: number;
  draws: number;
  /** The matches of the event, in this format, that don't say which hero the player used */
  ids: string[];
}

/** The events that don't say which hero the player used, newest first. One that went from
 *  Sealed to Draft comes once for each, as it takes a new hero there. So does each of two
 *  events that only GEM's number tells apart (On Demand, two Armories on one day). */
export function eventsWithoutHero(matches: MatchRecord[]): HerolessEvent[] {
  return computeEventStats(matches).flatMap(({ eventName, eventDate, matches: rounds }) => {
    const severalEvents = new Set(rounds.map((m) => m.gemEventId).filter(Boolean)).size > 1;
    const parts = new Map<string, MatchRecord[]>();
    for (const m of rounds) {
      if (m.heroPlayed && m.heroPlayed !== "Unknown") continue;
      const part = severalEvents ? `${m.format}|${m.gemEventId ?? ""}` : m.format;
      parts.set(part, [...(parts.get(part) ?? []), m]);
    }
    return [...parts.values()].flatMap((heroless) => {
      const { wins, losses, draws } = countResults(heroless);
      return wins + losses + draws > 0
        ? [{ eventName, eventDate, format: heroless[0].format, wins, losses, draws, ids: heroless.map((m) => m.id) }]
        : [];
    });
  });
}

// ── Tournament Analytics ──

export interface RoundRecord {
  round: string;
  roundNum: number;
  wins: number;
  losses: number;
  draws: number;
  total: number;
  winRate: number;
}

export interface StartPattern {
  pattern: string;
  count: number;
  pct: number;
  conversionRate: number; // % that finished with wins > losses
}

export interface HeroTournamentRecord {
  hero: string;
  events: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  eventWinRate: number; // % of events with positive record
}

export interface Tally {
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
}

export interface TournamentAnalytics {
  // First round
  r1Wins: number;
  r1Losses: number;
  r1Draws: number;
  r1WinRate: number;

  // Start patterns
  startPatterns: StartPattern[];

  // Round breakdown
  roundBreakdown: RoundRecord[];

  // Momentum & mental game
  bounceBackRate: number; // WR in round after a loss
  bounceBackWins: number;
  bounceBackTotal: number;
  streakWinRate: number; // WR when on 2+ win streak
  streakWins: number;
  streakTotal: number;
  afterByeWinRate: number; // WR in round after a bye
  afterByeWins: number;
  afterByeTotal: number;
  closerRate: number; // WR in final swiss round
  closerWins: number;
  closerTotal: number;
  bestRound: RoundRecord | null;
  worstRound: RoundRecord | null;

  /** Events that went into a second day; null when there were none. Its matches include the top 8. */
  day2: {
    events: number;
    top8s: number;
    first: Tally;
    second: Tally;
    /** Of the events that always have a second day: how many the player got into it */
    majors: { played: number; reached: number };
  } | null;

  // Tournament outcomes
  totalEvents: number;
  totalMatches: number;
  overallWinRate: number;
  top8Rate: number; // % of events making playoffs
  top8Count: number;
  undefeatedSwissRate: number;
  undefeatedSwissCount: number;
  avgFinalRecord: { wins: number; losses: number; draws: number };
  dropRate: number;
  dropCount: number;
  longestEventWinStreak: number; // most consecutive round wins in a single event
  longestCrossEventWinStreak: number; // consecutive wins across event boundaries
  consecutiveTop8s: number; // most consecutive events making top 8
  consecutiveEventWins: number; // most consecutive events won (champion)
  championCount: number; // tournament wins
  finalistCount: number; // events where player reached finals
  top4Count: number; // top 4 finishes
  submarineCount: number; // lost R1 but made top 8
  rightRecordWrongOrder: number; // had top 8 record but didn't make it (lost too early)

  // Hero tournament performance
  heroTournamentStats: HeroTournamentRecord[];

  // Trends over time (per event, chronological)
  eventTimeline: {
    date: string;
    eventName: string;
    eventType: string;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
    rollingWinRate: number; // rolling 10-event WR
  }[];

  // Events per month
  eventsPerMonth: { month: string; count: number }[];

  // Top 8s by venue
  venueTop8s: {
    venue: string;
    events: number;
    top8s: number;
    top8Rate: number;
    champions: number;
    finalists: number;
    winRate: number;
    wins: number;
    losses: number;
    draws: number;
  }[];
}

function recordOf(matches: MatchRecord[]): Tally {
  const { wins, losses, draws } = countResults(matches);
  const played = wins + losses + draws;
  return { wins, losses, draws, winRate: played > 0 ? (wins / played) * 100 : 0 };
}

/** Their rules give these a second day whatever the attendance; Nationals can be over in one. */
const TWO_DAY_EVENTS = new Set(["The Calling", "Pro Tour", "Worlds"]);

function computeDay2Record(events: EventStats[]): TournamentAnalytics["day2"] {
  const reached = events.filter((e) => e.matches.some((m) => m.day2));
  if (reached.length === 0) return null;
  const matches = reached.flatMap((e) => e.matches);
  const majors = events.filter((e) => TWO_DAY_EVENTS.has(e.eventType || ""));
  return {
    events: reached.length,
    top8s: reached.filter((e) => eventFinish(e)).length,
    first: recordOf(matches.filter((m) => !m.day2)),
    second: recordOf(matches.filter((m) => m.day2)),
    majors: { played: majors.length, reached: majors.filter((e) => reached.includes(e)).length },
  };
}

export function computeTournamentAnalytics(events: EventStats[]): TournamentAnalytics {
  // R1 record
  let r1Wins = 0, r1Losses = 0, r1Draws = 0;

  // Momentum tracking
  let bounceBackWins = 0, bounceBackTotal = 0;
  let streakWins = 0, streakTotal = 0;
  let afterByeWins = 0, afterByeTotal = 0;
  let closerWins = 0, closerTotal = 0;

  // Round breakdown
  const roundMap = new Map<number, { wins: number; losses: number; draws: number }>();

  // Start patterns
  const patternCounts = new Map<string, { count: number; positive: number }>();

  // Outcomes
  let top8Count = 0;
  let undefeatedSwissCount = 0;
  let dropCount = 0;
  let totalWins = 0, totalLosses = 0, totalDraws = 0, totalMatches = 0;
  let longestEventWinStreak = 0;

  // Hero tournament stats
  const heroEventMap = new Map<string, { events: number; wins: number; losses: number; draws: number; positiveEvents: number }>();

  // Timeline
  const timeline: TournamentAnalytics["eventTimeline"] = [];

  // Events per month
  const monthMap = new Map<string, number>();

  // Sort events chronologically for timeline
  const chronological = [...events].sort((a, b) =>
    dateMs(a.eventDate) - dateMs(b.eventDate)
  );

  for (const event of chronological) {
    const swiss = event.matches.filter(m => {
      const rn = getRoundNumber(m);
      return rn > 0 && rn < 1000 && m.result !== MatchResult.Bye;
    });
    const swissByes = event.matches.filter(m => {
      const rn = getRoundNumber(m);
      return rn > 0 && rn < 1000 && m.result === MatchResult.Bye;
    });
    const hasPlayoffs = event.matches.some(m => getRoundNumber(m) >= 1000);
    const allRoundMatches = event.matches.filter(m => getRoundNumber(m) > 0 && m.result !== MatchResult.Bye);

    totalWins += event.wins;
    totalLosses += event.losses;
    totalDraws += event.draws;
    totalMatches += event.totalMatches;

    // Events per month
    const month = event.eventDate.slice(0, 7); // YYYY-MM
    monthMap.set(month, (monthMap.get(month) || 0) + 1);

    // R1 record
    const r1Match = swiss.find(m => getRoundNumber(m) === 1);
    if (r1Match) {
      if (r1Match.result === MatchResult.Win) r1Wins++;
      else if (r1Match.result === MatchResult.Loss) r1Losses++;
      else if (r1Match.result === MatchResult.Draw) r1Draws++;
    }

    // Round breakdown + momentum stats
    let eventWinStreak = 0;
    let maxEventWinStreak = 0;
    const allInOrder = [...swiss, ...swissByes].sort((a, b) => getRoundNumber(a) - getRoundNumber(b));

    for (let i = 0; i < allInOrder.length; i++) {
      const m = allInOrder[i];
      const rn = getRoundNumber(m);

      if (m.result === MatchResult.Bye) {
        // Byes don't count in round breakdown but affect "after bye" tracking
        eventWinStreak = 0; // reset streak (not a win)
        continue;
      }

      // Round breakdown
      const cur = roundMap.get(rn) || { wins: 0, losses: 0, draws: 0 };
      if (m.result === MatchResult.Win) { cur.wins++; eventWinStreak++; }
      else if (m.result === MatchResult.Loss) { cur.losses++; eventWinStreak = 0; }
      else if (m.result === MatchResult.Draw) { cur.draws++; eventWinStreak = 0; }
      roundMap.set(rn, cur);
      maxEventWinStreak = Math.max(maxEventWinStreak, eventWinStreak);

      // Bounce-back: WR in round immediately after a loss
      if (i > 0) {
        const prev = allInOrder[i - 1];
        if (prev.result === MatchResult.Loss) {
          bounceBackTotal++;
          if (m.result === MatchResult.Win) bounceBackWins++;
        }
        // After bye
        if (prev.result === MatchResult.Bye) {
          afterByeTotal++;
          if (m.result === MatchResult.Win) afterByeWins++;
        }
      }

      // Streak WR: when on 2+ consecutive wins
      if (eventWinStreak >= 3) { // current win is #3+, so we WERE on a 2+ streak
        streakTotal++;
        streakWins++; // by definition we won
      } else if (i >= 2) {
        // Check if previous 2 were wins
        const p1 = allInOrder[i - 1];
        const p2 = allInOrder[i - 2];
        if (p1.result === MatchResult.Win && p2.result === MatchResult.Win) {
          streakTotal++;
          if (m.result === MatchResult.Win) streakWins++;
        }
      }
    }

    longestEventWinStreak = Math.max(longestEventWinStreak, maxEventWinStreak);

    // Closer rate: last swiss round
    if (swiss.length > 0) {
      const lastSwiss = swiss[swiss.length - 1];
      closerTotal++;
      if (lastSwiss.result === MatchResult.Win) closerWins++;
    }

    // Start patterns (need at least 2 swiss rounds)
    if (swiss.length >= 2) {
      const r1 = swiss.find(m => getRoundNumber(m) === 1);
      const r2 = swiss.find(m => getRoundNumber(m) === 2);
      if (r1 && r2) {
        let w = 0, l = 0, d = 0;
        if (r1.result === MatchResult.Win) w++;
        else if (r1.result === MatchResult.Loss) l++;
        else d++;
        if (r2.result === MatchResult.Win) w++;
        else if (r2.result === MatchResult.Loss) l++;
        else d++;
        const pattern = d > 0 ? `${w}-${l}-${d}` : `${w}-${l}`;
        const entry = patternCounts.get(pattern) || { count: 0, positive: 0 };
        entry.count++;
        if (event.wins > event.losses) entry.positive++;
        patternCounts.set(pattern, entry);
      }
    }

    // Top 8 (has playoff matches)
    if (hasPlayoffs) top8Count++;

    // Undefeated swiss
    const swissLosses = swiss.filter(m => m.result === MatchResult.Loss).length;
    if (swiss.length > 0 && swissLosses === 0) undefeatedSwissCount++;

    // Drop detection: events with significantly fewer rounds than expected
    // Heuristic: if event has < 3 matches and other events of same type have more
    if (allRoundMatches.length > 0 && allRoundMatches.length <= 2 && swiss.length <= 2) {
      const maxRound = Math.max(...swiss.map(m => getRoundNumber(m)), 0);
      if (maxRound > 0 && maxRound < 3 && !hasPlayoffs) dropCount++;
    }

    // Hero tournament stats
    const heroesInEvent = new Set(event.matches.map(m => m.heroPlayed).filter(Boolean));
    for (const hero of heroesInEvent) {
      const cur = heroEventMap.get(hero) || { events: 0, wins: 0, losses: 0, draws: 0, positiveEvents: 0 };
      const heroMatches = event.matches.filter(m => m.heroPlayed === hero && m.result !== MatchResult.Bye);
      const hw = heroMatches.filter(m => m.result === MatchResult.Win).length;
      const hl = heroMatches.filter(m => m.result === MatchResult.Loss).length;
      const hd = heroMatches.filter(m => m.result === MatchResult.Draw).length;
      cur.events++;
      cur.wins += hw;
      cur.losses += hl;
      cur.draws += hd;
      if (hw > hl) cur.positiveEvents++;
      heroEventMap.set(hero, cur);
    }

    // Timeline entry
    timeline.push({
      date: event.eventDate,
      eventName: event.eventName,
      eventType: event.eventType || "Other",
      wins: event.wins,
      losses: event.losses,
      draws: event.draws,
      winRate: event.winRate,
      rollingWinRate: 0, // filled below
    });
  }

  // Cross-event win streak (consecutive wins spanning event boundaries)
  let longestCrossEventWinStreak = 0;
  let currentCrossStreak = 0;
  for (const event of chronological) {
    const sorted = [...event.matches]
      .filter(m => getRoundNumber(m) > 0 && m.result !== MatchResult.Bye)
      .sort((a, b) => getRoundNumber(a) - getRoundNumber(b));
    for (const m of sorted) {
      if (m.result === MatchResult.Win) {
        currentCrossStreak++;
        longestCrossEventWinStreak = Math.max(longestCrossEventWinStreak, currentCrossStreak);
      } else {
        currentCrossStreak = 0;
      }
    }
  }

  // Consecutive top 8s (most consecutive events making playoffs)
  let consecutiveTop8s = 0;
  let currentTop8Streak = 0;
  for (const event of chronological) {
    const hasPlayoffsInEvent = event.matches.some(m => getRoundNumber(m) >= 1000);
    if (hasPlayoffsInEvent) {
      currentTop8Streak++;
      consecutiveTop8s = Math.max(consecutiveTop8s, currentTop8Streak);
    } else {
      currentTop8Streak = 0;
    }
  }

  // Consecutive event wins (champion — uses computePlayoffFinishes for consistency)
  const allFinishes = computePlayoffFinishes(chronological);
  const championEvents = new Set(
    allFinishes.filter(f => f.type === "champion").map(f => `${f.eventName}|${f.eventDate}`)
  );
  let consecutiveEventWins = 0;
  let currentEventWinStreak = 0;
  for (const event of chronological) {
    if (championEvents.has(`${event.eventName}|${event.eventDate}`)) {
      currentEventWinStreak++;
      consecutiveEventWins = Math.max(consecutiveEventWins, currentEventWinStreak);
    } else {
      currentEventWinStreak = 0;
    }
  }

  // Submarines: lost R1 but made top 8
  const top8EventKeys = new Set(
    allFinishes.map(f => `${f.eventName}|${f.eventDate}`)
  );
  let submarineCount = 0;
  for (const event of chronological) {
    const r1 = event.matches.find(m => getRoundNumber(m) === 1 && m.result !== MatchResult.Bye);
    if (r1 && r1.result === MatchResult.Loss && top8EventKeys.has(`${event.eventName}|${event.eventDate}`)) {
      submarineCount++;
    }
  }

  // Right record wrong order: had a record good enough for top 8 but didn't make it
  // For each event WITHOUT top 8, check if their swiss W-L was >= the best non-top-8 record
  // Simpler: events where wins > losses AND no top 8 AND at least 3 swiss rounds
  let rightRecordWrongOrder = 0;
  for (const event of chronological) {
    const key = `${event.eventName}|${event.eventDate}`;
    if (top8EventKeys.has(key)) continue; // already made top 8
    const swiss = event.matches.filter(m => {
      const rn = getRoundNumber(m);
      return rn > 0 && rn < 1000 && m.result !== MatchResult.Bye;
    });
    if (swiss.length < 3) continue;
    const w = swiss.filter(m => m.result === MatchResult.Win).length;
    const l = swiss.filter(m => m.result === MatchResult.Loss).length;
    // Typically top 8 requires X-1 or X-2 in a 5+ round event
    // Heuristic: positive record (wins > losses) with at most 1 loss in 4+ rounds
    if (swiss.length >= 4 && w > l && l <= 1) {
      rightRecordWrongOrder++;
    }
  }

  // Compute rolling 10-event win rate
  for (let i = 0; i < timeline.length; i++) {
    const window = timeline.slice(Math.max(0, i - 9), i + 1);
    const w = window.reduce((sum, e) => sum + e.wins, 0);
    const l = window.reduce((sum, e) => sum + e.losses, 0);
    const d = window.reduce((sum, e) => sum + e.draws, 0);
    const t = w + l + d;
    timeline[i].rollingWinRate = t > 0 ? (w / t) * 100 : 0;
  }

  // Build round breakdown sorted: every swiss round, then the cut as one row
  const roundBreakdown: RoundRecord[] = [...roundMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([roundNum, data]) => {
      const total = data.wins + data.losses + data.draws;
      return { round: `R${roundNum}`, roundNum, ...data, total, winRate: total > 0 ? (data.wins / total) * 100 : 0 };
    });
  const cut = recordOf(events.flatMap((e) => e.matches.filter((m) => getRoundNumber(m) >= UNNUMBERED_CUT)));
  const cutTotal = cut.wins + cut.losses + cut.draws;
  if (cutTotal > 0) roundBreakdown.push({ round: "Playoffs", roundNum: UNNUMBERED_CUT, ...cut, total: cutTotal });

  // Best/worst round (swiss only, min 3 matches)
  const swissRounds = roundBreakdown.filter(r => r.roundNum < 1000 && r.total >= 3);
  const bestRound = swissRounds.length > 0
    ? swissRounds.reduce((best, r) => r.winRate > best.winRate ? r : best)
    : null;
  const worstRound = swissRounds.length > 0
    ? swissRounds.reduce((worst, r) => r.winRate < worst.winRate ? r : worst)
    : null;

  // Start patterns sorted by count
  const startPatterns: StartPattern[] = [...patternCounts.entries()]
    .map(([pattern, data]) => ({
      pattern,
      count: data.count,
      pct: events.length > 0 ? (data.count / events.length) * 100 : 0,
      conversionRate: data.count > 0 ? (data.positive / data.count) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Hero tournament stats sorted by events
  const heroTournamentStats: HeroTournamentRecord[] = [...heroEventMap.entries()]
    .map(([hero, data]) => {
      const total = data.wins + data.losses + data.draws;
      return {
        hero,
        events: data.events,
        wins: data.wins,
        losses: data.losses,
        draws: data.draws,
        winRate: total > 0 ? (data.wins / total) * 100 : 0,
        eventWinRate: data.events > 0 ? (data.positiveEvents / data.events) * 100 : 0,
      };
    })
    .filter(h => h.hero && h.hero !== "Unknown")
    .sort((a, b) => b.events - a.events);

  // Events per month
  const eventsPerMonth = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, count]) => ({ month, count }));

  // Top 8s by venue
  const venueAgg = new Map<string, { events: number; top8s: number; champions: number; finalists: number; wins: number; losses: number; draws: number }>();
  const finishKeys = new Set(allFinishes.map(f => `${f.eventName}|${f.eventDate}`));
  const championKeys = new Set(allFinishes.filter(f => f.type === "champion").map(f => `${f.eventName}|${f.eventDate}`));
  const finalistKeys = new Set(allFinishes.filter(f => f.type === "finalist").map(f => `${f.eventName}|${f.eventDate}`));

  for (const evt of events) {
    const venue = evt.venue || "Unknown";
    let entry = venueAgg.get(venue);
    if (!entry) entry = { events: 0, top8s: 0, champions: 0, finalists: 0, wins: 0, losses: 0, draws: 0 };
    entry.events++;
    entry.wins += evt.wins;
    entry.losses += evt.losses;
    entry.draws += evt.draws;
    const key = `${evt.eventName}|${evt.eventDate}`;
    if (finishKeys.has(key)) entry.top8s++;
    if (championKeys.has(key)) entry.champions++;
    if (finalistKeys.has(key)) entry.finalists++;
    venueAgg.set(venue, entry);
  }

  const venueTop8s = [...venueAgg.entries()]
    .filter(([v]) => v !== "Unknown")
    .map(([venue, d]) => ({
      venue,
      events: d.events,
      top8s: d.top8s,
      top8Rate: d.events > 0 ? (d.top8s / d.events) * 100 : 0,
      champions: d.champions,
      finalists: d.finalists,
      winRate: (d.wins + d.losses + d.draws) > 0 ? (d.wins / (d.wins + d.losses + d.draws)) * 100 : 0,
      wins: d.wins,
      losses: d.losses,
      draws: d.draws,
    }))
    .sort((a, b) => b.events - a.events);

  const r1Total = r1Wins + r1Losses + r1Draws;

  return {
    r1Wins,
    r1Losses,
    r1Draws,
    r1WinRate: r1Total > 0 ? (r1Wins / r1Total) * 100 : 0,

    startPatterns,
    roundBreakdown,
    day2: computeDay2Record(events),

    bounceBackRate: bounceBackTotal > 0 ? (bounceBackWins / bounceBackTotal) * 100 : 0,
    bounceBackWins,
    bounceBackTotal,
    streakWinRate: streakTotal > 0 ? (streakWins / streakTotal) * 100 : 0,
    streakWins,
    streakTotal,
    afterByeWinRate: afterByeTotal > 0 ? (afterByeWins / afterByeTotal) * 100 : 0,
    afterByeWins,
    afterByeTotal,
    closerRate: closerTotal > 0 ? (closerWins / closerTotal) * 100 : 0,
    closerWins,
    closerTotal,
    bestRound,
    worstRound,

    totalEvents: events.length,
    totalMatches,
    overallWinRate: totalMatches > 0 ? (totalWins / totalMatches) * 100 : 0,
    top8Rate: events.length > 0 ? (top8Count / events.length) * 100 : 0,
    top8Count,
    undefeatedSwissRate: events.length > 0 ? (undefeatedSwissCount / events.length) * 100 : 0,
    undefeatedSwissCount,
    avgFinalRecord: events.length > 0
      ? { wins: totalWins / events.length, losses: totalLosses / events.length, draws: totalDraws / events.length }
      : { wins: 0, losses: 0, draws: 0 },
    dropRate: events.length > 0 ? (dropCount / events.length) * 100 : 0,
    dropCount,
    longestEventWinStreak,
    longestCrossEventWinStreak,
    consecutiveTop8s,
    consecutiveEventWins,
    championCount: allFinishes.filter(f => f.type === "champion").length,
    finalistCount: allFinishes.filter(f => f.type === "finalist").length,
    top4Count: allFinishes.filter(f => f.type === "top4").length,
    submarineCount,
    rightRecordWrongOrder,

    heroTournamentStats,
    eventTimeline: timeline,
    eventsPerMonth,
    venueTop8s,
  };
}
