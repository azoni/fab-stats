import type { MatchRecord } from "@/types";
import { MatchResult } from "@/types";
import {
  computeOverallStats,
  computeHeroStats,
  computeOpponentStats,
  computeEventStats,
  computeEventTypeStats,
  computePlayoffFinishes,
  computeVenueStats,
} from "./stats";
import { countOpponents } from "./opponent-groups";

export interface WrappedStats {
  totalMatches: number;
  totalEvents: number;
  dateRange: { first: string; last: string };
  record: { wins: number; losses: number; draws: number; winRate: number };
  heroesPlayed: number;
  opponents: number;
  mostPlayedHero: { name: string; matches: number; winRate: number } | null;
  bestHero: { name: string; matches: number; winRate: number } | null;
  /** The opponent faced most often */
  rival: {
    name: string;
    matches: number;
    wins: number;
    losses: number;
  } | null;
  /** The opponent with the best record against the player */
  nemesis: {
    name: string;
    matches: number;
    wins: number;
    losses: number;
    winRate: number;
  } | null;
  longestWinStreak: number;
  longestLossStreak: number;
  formatBreakdown: { name: string; count: number }[];
  favoriteFormat: { name: string; count: number; winRate: number } | null;
  homeVenue: { name: string; matches: number; winRate: number } | null;
  eventTypeBreakdown: { type: string; count: number; winRate: number }[];
  monthlyData: {
    month: string;
    matches: number;
    wins: number;
    winRate: number;
  }[];
  bestMonth: { month: string; matches: number; winRate: number } | null;
  busiestMonth: { month: string; matches: number } | null;
  playoffAppearances: { top8: number; top4: number; finals: number; titles: number };
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Matches a year needs before there is anything to look back on. */
export const MIN_WRAPPED_MATCHES = 5;

const isPlayed = (m: MatchRecord) => m.result !== MatchResult.Bye;

export const countPlayed = (matches: MatchRecord[]) => matches.filter(isPlayed).length;

export const matchesOfYear = (matches: MatchRecord[], year: string) =>
  matches.filter((m) => (m.date || "").startsWith(year));

/** December and January are for looking back. The year the home page then offers,
 *  or null in the rest of the year. */
export function getWrappedSeason(today = new Date()): string | null {
  const month = today.getUTCMonth();
  if (month === 11) return String(today.getUTCFullYear());
  return month === 0 ? String(today.getUTCFullYear() - 1) : null;
}

/** The years with enough matches, newest first. A mistyped date in the future
 *  must not make 2065 the year in review. */
export function getWrappedYears(matches: MatchRecord[], today = new Date()): string[] {
  const thisYear = today.getUTCFullYear();
  const counts = new Map<string, number>();
  for (const m of matches) {
    const year = (m.date || "").slice(0, 4);
    if (!isPlayed(m) || !/^\d{4}$/.test(year) || Number(year) > thisYear) continue;
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count >= MIN_WRAPPED_MATCHES)
    .map(([year]) => year)
    .sort((a, b) => b.localeCompare(a));
}

/** The year to open with: the newest one, except that January and February look
 *  back on the year that just ended. */
export function getDefaultWrappedYear(matches: MatchRecord[], today = new Date()): string {
  const years = getWrappedYears(matches, today);
  const lastYear = String(today.getUTCFullYear() - 1);
  if (today.getUTCMonth() < 2 && years.includes(lastYear)) return lastYear;
  return years[0] ?? String(today.getUTCFullYear());
}

export function computeWrappedStats(matches: MatchRecord[]): WrappedStats {
  const overall = computeOverallStats(matches);
  const heroStats = computeHeroStats(matches);
  const opponentStats = computeOpponentStats(matches);
  const eventStats = computeEventStats(matches);
  const eventTypeStats = computeEventTypeStats(matches);
  const venueStats = computeVenueStats(matches).filter(
    (v) => v.venue !== "Unknown"
  );

  // Date range
  const sorted = [...matches].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const dateRange = {
    first: sorted[0]?.date || "",
    last: sorted[sorted.length - 1]?.date || "",
  };

  // Hero stats — filter out "Unknown"
  const realHeroes = heroStats.filter((h) => h.heroName !== "Unknown");
  const mostPlayedHero =
    realHeroes.length > 0
      ? {
          name: realHeroes[0].heroName,
          matches: realHeroes[0].totalMatches,
          winRate: realHeroes[0].winRate,
        }
      : null;

  const bestHero =
    realHeroes.filter((h) => h.totalMatches >= 5).length > 0
      ? (() => {
          const best = [...realHeroes]
            .filter((h) => h.totalMatches >= 5)
            .sort((a, b) => b.winRate - a.winRate)[0];
          return {
            name: best.heroName,
            matches: best.totalMatches,
            winRate: best.winRate,
          };
        })()
      : null;

  // Rival and nemesis mean the same here as on the home and Opponents pages:
  // 3+ matches, the one faced most often and the one who usually wins.
  const qualifiedOpponents = opponentStats.filter(
    (o) => o.totalMatches >= 3 && o.opponentName !== "Unknown"
  );
  const mostPlayed = [...qualifiedOpponents].sort(
    (a, b) => b.totalMatches - a.totalMatches
  )[0];
  const rival = mostPlayed
    ? {
        name: mostPlayed.opponentName,
        matches: mostPlayed.totalMatches,
        wins: mostPlayed.wins,
        losses: mostPlayed.losses,
      }
    : null;

  const toughest = qualifiedOpponents
    .filter((o) => o.losses > o.wins)
    .sort((a, b) => a.winRate - b.winRate || b.losses - a.losses)[0];
  const nemesis = toughest
    ? {
        name: toughest.opponentName,
        matches: toughest.totalMatches,
        wins: toughest.wins,
        losses: toughest.losses,
        winRate: toughest.winRate,
      }
    : null;

  // Format breakdown
  const formatMap = new Map<string, number>();
  for (const m of matches) {
    if (!isPlayed(m)) continue;
    formatMap.set(m.format, (formatMap.get(m.format) ?? 0) + 1);
  }
  const formatBreakdown = Array.from(formatMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Favorite format — most played with win rate
  const favoriteFormat =
    formatBreakdown.length > 0
      ? (() => {
          const fav = formatBreakdown[0];
          const favMatches = matches.filter((m) => m.format === fav.name);
          const wins = favMatches.filter(
            (m) => m.result === MatchResult.Win
          ).length;
          const losses = favMatches.filter(
            (m) => m.result === MatchResult.Loss
          ).length;
          const draws = favMatches.filter(
            (m) => m.result === MatchResult.Draw
          ).length;
          const played = wins + losses + draws;
          return {
            name: fav.name,
            count: fav.count,
            winRate: played > 0 ? (wins / played) * 100 : 0,
          };
        })()
      : null;

  // Home venue
  const homeVenue =
    venueStats.length > 0
      ? {
          name: venueStats[0].venue,
          matches: venueStats[0].totalMatches,
          winRate: venueStats[0].winRate,
        }
      : null;

  // Event type breakdown
  const eventTypeBreakdown = eventTypeStats
    .filter((e) => e.eventType !== "Other")
    .map((e) => ({
      type: e.eventType,
      count: e.totalMatches,
      winRate: e.winRate,
    }));

  // Monthly data — build all 12 months
  const monthlyData = MONTH_NAMES.map((monthName, i) => {
    const monthStr = String(i + 1).padStart(2, "0");
    const monthMatches = matches.filter((m) => {
      const parts = m.date.split("-");
      return parts[1] === monthStr;
    });
    const wins = monthMatches.filter(
      (m) => m.result === MatchResult.Win
    ).length;
    const losses = monthMatches.filter(
      (m) => m.result === MatchResult.Loss
    ).length;
    const draws = monthMatches.filter(
      (m) => m.result === MatchResult.Draw
    ).length;
    const played = wins + losses + draws;
    return {
      month: monthName,
      matches: played,
      wins,
      winRate:
        played > 0 ? (wins / played) * 100 : 0,
    };
  });

  // Best month (min 3 matches)
  const activeMonths = monthlyData.filter((m) => m.matches >= 3);
  const bestMonth =
    activeMonths.length > 0
      ? [...activeMonths].sort((a, b) => b.winRate - a.winRate)[0]
      : null;

  const busiest = [...monthlyData].sort((a, b) => b.matches - a.matches)[0];
  const busiestMonth = busiest.matches > 0 ? { month: busiest.month, matches: busiest.matches } : null;

  // Events that ended in the top cut, each counted for every stage it reached:
  // whoever played a final also made that top 8.
  const finishes = computePlayoffFinishes(eventStats);
  const top8 = finishes.length;
  const top4 = finishes.filter((f) => f.type !== "top8").length;
  const finals = finishes.filter((f) => f.type === "finalist" || f.type === "champion").length;
  const titles = finishes.filter((f) => f.type === "champion").length;

  return {
    totalMatches: overall.totalMatches,
    totalEvents: eventStats.length,
    dateRange,
    record: {
      wins: overall.totalWins,
      losses: overall.totalLosses,
      draws: overall.totalDraws,
      winRate: overall.overallWinRate,
    },
    heroesPlayed: realHeroes.length,
    opponents: countOpponents(matches),
    mostPlayedHero,
    bestHero,
    nemesis,
    rival,
    longestWinStreak: overall.streaks.longestWinStreak,
    longestLossStreak: overall.streaks.longestLossStreak,
    formatBreakdown,
    favoriteFormat,
    homeVenue,
    eventTypeBreakdown,
    monthlyData,
    bestMonth,
    busiestMonth,
    playoffAppearances: { top8, top4, finals, titles },
  };
}

/** What players call the formats whose names are too long for the picture. */
const FORMAT_SHORT: Record<string, string> = { "Classic Constructed": "CC", "Ultimate Pit Fight": "UPF" };

/** The four things the picture tells beside the record, the proudest first. The
 *  picture is for everybody to see, so it names neither opponents nor stores. */
export function getWrappedHighlights(stats: WrappedStats): { label: string; value: string }[] {
  const { top8, titles } = stats.playoffAppearances;
  const highlights: { label: string; value: string | number | false | undefined }[] = [
    { label: titles === 1 ? "Event win" : "Event wins", value: titles > 0 && titles },
    { label: top8 === 1 ? "Top 8" : "Top 8s", value: top8 > 0 && top8 },
    { label: "Best streak", value: stats.longestWinStreak >= 2 && `${stats.longestWinStreak} wins` },
    { label: "Opponents", value: stats.opponents > 0 && stats.opponents },
    { label: "Busiest month", value: stats.busiestMonth?.month },
    { label: "Heroes played", value: stats.heroesPlayed > 1 && stats.heroesPlayed },
    { label: "Main format", value: FORMAT_SHORT[stats.favoriteFormat?.name ?? ""] ?? stats.favoriteFormat?.name },
    { label: "Formats", value: stats.formatBreakdown.length },
  ];
  return highlights.flatMap(({ label, value }) => (value ? [{ label, value: String(value) }] : [])).slice(0, 4);
}
