/**
 * A player's last 7 and 30 days, as a leaderboard entry holds them.
 *
 * The numbers are only true for the day they are counted on, and an entry is only written when its
 * player opens the site or imports. That's why the compactor counts them again for everybody, every
 * day (netlify/functions/leaderboard-compactor.mts). It shares this file, so nothing in here may
 * import Firebase.
 */
import { getMonthStart, getWeekStart, getWindowEnd } from "./rolling-windows";
import { getEventType } from "./stats";
import { MatchResult, type MatchRecord } from "@/types";

/** The fields of a match that are looked at here, for a query that reads no others. */
export const RECENT_FIELDS = [
  "date",
  "result",
  "heroPlayed",
  "format",
  "eventType",
  "eventTypeOverride",
  "notes",
] as const;

type RecentMatch = Pick<MatchRecord, (typeof RECENT_FIELDS)[number]>;

export function isValidHeroName(name: string): boolean {
  if (!name || name.length < 2) return false;
  const lower = name.toLowerCase().trim();
  const blocked = [
    "not rated",
    "rated",
    "unrated",
    "competitive",
    "casual",
    "classic constructed",
    "blitz",
    "draft",
    "sealed",
    "clash",
    "ultimate pit fight",
    "other",
    "unknown",
  ];
  if (blocked.includes(lower)) return false;
  if (/\b(19|20)\d{2}\b/.test(name)) return false;
  return true;
}

const wins = (matches: RecentMatch[]) => matches.filter((m) => m.result === MatchResult.Win).length;

function heroBreakdown(matches: RecentMatch[]) {
  const heroes = new Map<string, { matches: number; wins: number }>();
  for (const m of matches) {
    if (!m.heroPlayed || !isValidHeroName(m.heroPlayed)) continue;
    const key = `${m.heroPlayed}|${m.format}|${getEventType(m)}`;
    const cur = heroes.get(key) || { matches: 0, wins: 0 };
    cur.matches++;
    if (m.result === MatchResult.Win) cur.wins++;
    heroes.set(key, cur);
  }
  return [...heroes.entries()]
    .sort((a, b) => b[1].matches - a[1].matches)
    .slice(0, 15)
    .map(([key, data]) => {
      const [hero, format, eventType] = key.split("|");
      return { hero, format, eventType, ...data };
    });
}

/**
 * The weekly and monthly numbers of an entry, as of today.
 *
 * @param matches the player's matches, at least those of the last 30 days
 * @param total how many the player has altogether, byes included
 */
export function countRecent(matches: RecentMatch[], total: number) {
  const end = getWindowEnd();
  const since = (start: string, small: number) => {
    const played = matches.filter((m) => m.date >= start && m.date <= end && m.result !== MatchResult.Bye);
    // When nearly all matches of a player seem to be this recent, their dates are almost certainly
    // wrong: the day of a bulk import instead of the days of the events.
    return total > small && played.length > total * 0.8 ? [] : played;
  };

  const weekStart = getWeekStart();
  const monthStart = getMonthStart();
  const week = since(weekStart, 30);
  const month = since(monthStart, 50);
  return {
    weeklyMatches: week.length,
    weeklyWins: wins(week),
    weekStart,
    weeklyHeroBreakdown: heroBreakdown(week),
    monthlyMatches: month.length,
    monthlyWins: wins(month),
    monthlyWinRate: month.length > 0 ? (wins(month) / month.length) * 100 : 0,
    monthStart,
    monthlyHeroBreakdown: heroBreakdown(month),
  };
}
