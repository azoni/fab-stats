import { MatchResult, type HeroMatchupDoc, type MatchRecord } from "@/types";
import { getHeroByName, resolveHeroName } from "@/lib/heroes";
import { getEventType, isRatedMatch, refineEventType } from "@/lib/stats";

export interface CommunityMatchupCell {
  hero1: string;
  hero2: string;
  hero1Wins: number;
  hero2Wins: number;
  draws: number;
  total: number;
}

function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new RangeError("Invalid community matchup date range");
  }
  return date;
}

function monthString(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/**
 * Community records are monthly aggregates, not exact-day records.
 * Only "all" returns an empty list, the reader's explicit all-time sentinel.
 * Legacy 30d/90d presets retain their two-/three-calendar-month windows.
 */
export function getMonthsForPreset(preset: string, now = new Date()): string[] {
  if (preset === "all") return [];

  if (preset.startsWith("custom:")) {
    const parts = preset.split(":");
    if (parts.length !== 3) {
      throw new RangeError("Invalid community matchup date range");
    }
    const start = parseDate(parts[1]);
    const end = parseDate(parts[2]);
    if (start > end) {
      throw new RangeError("Invalid community matchup date range");
    }
    // Start at day one so late-month dates cannot skip shorter months or the
    // final month when its end day is earlier than the range's starting day.
    start.setUTCDate(1);
    end.setUTCDate(1);
    const months: string[] = [];
    for (; start <= end; start.setUTCMonth(start.getUTCMonth() + 1)) {
      months.push(monthString(start));
    }
    return months;
  }

  if (!Number.isFinite(now.getTime())) {
    throw new RangeError("Invalid community matchup date");
  }
  const current = new Date(now);
  current.setUTCDate(1);
  current.setUTCHours(0, 0, 0, 0);
  const count = preset === "30d" ? 2 : preset === "90d" ? 3 : 1;
  current.setUTCMonth(current.getUTCMonth() - count + 1);
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    months.push(monthString(current));
    current.setUTCMonth(current.getUTCMonth() + 1);
  }
  return months;
}

type MatchupTally = Pick<CommunityMatchupCell, "hero1Wins" | "hero2Wins" | "draws" | "total">;

/** Numbers at the ends of a tree, laid out like a HeroMatchupDoc */
export type CountTree = { [key: string]: number | CountTree };

/** By how much the counters of one hero pair and month change */
export interface MatchupChange {
  hero1: string;
  hero2: string;
  month: string;
  counts: CountTree & MatchupTally;
}

const changesNothing = (counts: CountTree): boolean =>
  Object.values(counts).every((n) => (typeof n === "number" ? n === 0 : changesNothing(n)));

/**
 * What the community counters gain from these matches, and lose from others. Every
 * place that adds, removes or edits matches goes through here, so that whatever was
 * counted once can be taken out again. Heroes that aren't in the card list don't count.
 */
export function tallyMatchups(
  userId: string,
  added: readonly MatchRecord[],
  removed: readonly MatchRecord[] = [],
): MatchupChange[] {
  const changes = new Map<string, MatchupChange>();

  const count = (match: MatchRecord, step: 1 | -1) => {
    const { result } = match;
    if (result !== MatchResult.Win && result !== MatchResult.Loss && result !== MatchResult.Draw) return;
    const mine = getHeroByName(resolveHeroName(match.heroPlayed) ?? "")?.name;
    const theirs = getHeroByName(resolveHeroName(match.opponentHero ?? "") ?? "")?.name;
    if (!mine || !theirs) return;
    // Both players of a mirror match may import it: only one side counts
    if (mine === theirs && (!match.opponentGemId || userId >= match.opponentGemId)) return;

    const [hero1, hero2] = [mine, theirs].sort();
    const month = match.date.slice(0, 7);
    const key = `${hero1}|${hero2}|${month}`;
    let change = changes.get(key);
    if (!change) {
      change = { hero1, hero2, month, counts: { hero1Wins: 0, hero2Wins: 0, draws: 0, total: 0 } };
      changes.set(key, change);
    }

    const outcome =
      result === MatchResult.Draw ? "draws" : (result === MatchResult.Win) === (mine === hero1) ? "hero1Wins" : "hero2Wins";
    const format = match.format || "Unknown";
    const eventType = getEventType(match);
    for (const path of [
      [],
      ["byFormat", format],
      ["byRated", isRatedMatch(match) ? "rated" : "unrated"],
      ["byEventType", eventType],
      ["byFormatEventType", format, eventType],
    ]) {
      let node: CountTree = change.counts;
      for (const part of path) node = (node[part] ??= {}) as CountTree;
      for (const field of ["hero1Wins", "hero2Wins", "draws", "total"]) {
        node[field] = ((node[field] as number) ?? 0) + (field === outcome || field === "total" ? step : 0);
      }
    }
  };

  added.forEach((m) => count(m, 1));
  removed.forEach((m) => count(m, -1));
  return [...changes.values()].filter((c) => !changesNothing(c.counts));
}

const EVENT_TYPE_ALIASES: Record<string, string> = {
  calling: "The Calling",
  "the calling": "The Calling",
  rtn: "Road to Nationals",
  "road to national": "Road to Nationals",
  "road to nationals": "Road to Nationals",
  pq: "ProQuest",
  proquest: "ProQuest",
  "pro quest": "ProQuest",
  "battle hardened": "Battle Hardened",
  "pro tour": "Pro Tour",
  worlds: "Worlds",
  "world championship": "Worlds",
};

function normalizeEventTypeLabel(value: string): string {
  const trimmed = value.trim();
  return EVENT_TYPE_ALIASES[trimmed.toLowerCase()] || refineEventType(trimmed, trimmed);
}

function findEventTypeStats(map: Record<string, MatchupTally> | undefined, target: string): MatchupTally | null {
  if (!map) return null;
  if (map[target]) return map[target];
  const normalizedTarget = normalizeEventTypeLabel(target);
  for (const [key, stats] of Object.entries(map)) {
    if (key === target || key.toLowerCase() === target.toLowerCase()) return stats;
    if (normalizeEventTypeLabel(key) === normalizedTarget) return stats;
  }
  return null;
}

function findFormatEventTypeStats(
  map: HeroMatchupDoc["byFormatEventType"],
  format: string,
  eventType: string,
): MatchupTally | null {
  if (!map) return null;
  const formatMap = map[format] || Object.entries(map).find(([key]) => key.toLowerCase() === format.toLowerCase())?.[1];
  return findEventTypeStats(formatMap, eventType);
}

/** Aggregate only available dimensions; callers must guard unsupported rated intersections. */
export function aggregateCommunityHeroMatchups(
  docs: readonly HeroMatchupDoc[],
  format?: string,
  rated?: "rated" | "unrated",
  eventType?: string,
): CommunityMatchupCell[] {
  const pairMap = new Map<string, CommunityMatchupCell>();

  for (const doc of docs) {
    let source: MatchupTally | null;
    if (format && eventType) {
      // An absent intersection must not admit this event's other formats.
      source = findFormatEventTypeStats(doc.byFormatEventType, format, eventType);
    } else if (eventType) {
      source = findEventTypeStats(doc.byEventType, eventType);
    } else if (format) {
      // Preserve the existing format precedence for legacy callers. There is
      // no format/rated intersection in the stored monthly schema.
      source = doc.byFormat?.[format] || null;
    } else if (rated) {
      source = doc.byRated?.[rated] || null;
    } else {
      source = doc;
    }
    if (!source) continue;

    const key = JSON.stringify([doc.hero1, doc.hero2]);
    let cell = pairMap.get(key);
    if (!cell) {
      cell = {
        hero1: doc.hero1,
        hero2: doc.hero2,
        hero1Wins: 0,
        hero2Wins: 0,
        draws: 0,
        total: 0,
      };
      pairMap.set(key, cell);
    }
    cell.hero1Wins += source.hero1Wins;
    cell.hero2Wins += source.hero2Wins;
    cell.draws += source.draws;
    cell.total += source.total;
  }
  return [...pairMap.values()].filter((cell) => cell.total > 0);
}
