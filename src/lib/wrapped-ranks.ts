/**
 * What all players' years look like next to each other: the Wrapped pack takes its rarities and its
 * "More matches than 80% of players" from it. `netlify/functions/wrapped-ranks.mts` keeps it up to
 * date, `wrapped-live.ts` reads it. Only sorted numbers come out: no names, no ids.
 */
import type { WrappedStats } from "./wrapped";
import { MIN_RANKED_WIN_RATE_MATCHES, type RankedStat, type WrappedRanks } from "./wrapped-cards";

const VALUES: [RankedStat, (s: WrappedStats) => number | null][] = [
  ["matches", (s) => s.totalMatches],
  ["events", (s) => s.totalEvents],
  ["opponents", (s) => s.opponents],
  ["heroes", (s) => s.heroesPlayed],
  ["stores", (s) => s.stores],
  ["streak", (s) => s.longestWinStreak],
  ["winRate", (s) => (s.totalMatches >= MIN_RANKED_WIN_RATE_MATCHES ? s.record.winRate : null)],
  ["top8s", (s) => s.playoffAppearances.top8],
  ["finals", (s) => s.playoffAppearances.finals],
  ["titles", (s) => s.playoffAppearances.titles],
  ["finish", (s) => s.finishScore],
];

/** What counts of one player's year: a number for each of the values above, and the matches with each hero */
export type YearNumbers = [values: (number | null)[], heroes: Record<string, number>];

export const numbersOf = (stats: WrappedStats): YearNumbers => [
  VALUES.map(([, value]) => value(stats)),
  Object.fromEntries(stats.heroes.map((h) => [h.name, h.matches])),
];

/** The values that equally large parts of the players stay within: 99 of them are percents. */
function cuts(values: number[], steps: number): number[] {
  if (values.length < steps) return [];
  const sorted = [...values].sort((a, b) => a - b);
  return Array.from({ length: steps - 1 }, (_, i) =>
    Number(sorted[Math.floor(((i + 1) / steps) * sorted.length)].toFixed(1)),
  );
}

export function rankYears(year: number, day: string, players: YearNumbers[]): WrappedRanks {
  const heroes = new Map<string, number[]>();
  for (const [, mine] of players)
    for (const [hero, matches] of Object.entries(mine)) heroes.set(hero, [...(heroes.get(hero) ?? []), matches]);
  return {
    year,
    day,
    players: players.length,
    stats: Object.fromEntries(
      VALUES.map(([stat], i) => [
        stat,
        cuts(
          players.map(([values]) => values[i]).filter((v) => v !== null),
          100,
        ),
      ]),
    ) as WrappedRanks["stats"],
    // A hero with fewer than 20 players has no "more than most"
    heroes: Object.fromEntries(
      [...heroes]
        .filter(([, matches]) => matches.length >= 20)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([hero, matches]) => [hero, cuts(matches, matches.length >= 50 ? 50 : 20)]),
    ),
  };
}
