import { getDateOffset } from "@/lib/games/date";
import { dealer } from "@/lib/games/deal";
import { dateToSeed, mulberry32 } from "@/lib/games/seeded-random";
import pairsOf2026 from "./pairs-2026-12.json";
import type { MatchupRound, Pair } from "./types";

export const TOTAL_ROUNDS = 10;
export const WIN_THRESHOLD = 7;

/**
 * The numbers come from a file, not from the database: there they change with every import, and two
 * players got different rounds on the same day. Newer ones are written by scripts/gen-matchup-pairs.ts
 * and get a line of their own here, with a first day in the future.
 */
const ERAS = [{ from: "2027-01-01", pairs: pairsOf2026 as Pair[] }];

/** Days that are dealt ahead, so that there are always enough pairs to choose from */
const AHEAD = 4;

const decks = ERAS.map(({ from, pairs }, i) => {
  const deal = dealer({ eras: [{ from, keys: pairs.map((_, at) => at) }], perDay: TOTAL_ROUNDS, seed: 20 + i });
  const dealt = (day: number) => deal(getDateOffset(from, day)).map((at) => pairs[at as number]);
  const waiting = Array.from({ length: AHEAD }, (_, day) => dealt(day)).flat();
  const days: Pair[][] = [];
  return {
    from,
    /** No hero is in two rounds of a day: the second pair waits for the next one. */
    on(day: number): Pair[] {
      while (days.length <= day) {
        const today: Pair[] = [];
        waiting.push(...dealt(days.length + AHEAD));
        for (let i = 0; i < waiting.length && today.length < TOTAL_ROUNDS; ) {
          const [hero1, hero2] = waiting[i];
          if (today.some((pair) => pair.includes(hero1) || pair.includes(hero2))) i++;
          else today.push(...waiting.splice(i, 1));
        }
        days.push(today);
      }
      return days[day];
    },
  };
});

const percent = (wins: number, games: number) => Math.round((wins / games) * 1000) / 10;

/** The day's rounds. They begin with the clearest matchup and end with the closest. */
export function generateDailyMatchups(dateStr: string): MatchupRound[] {
  const deck = decks.findLast(({ from }) => from <= dateStr) ?? decks[0];
  const day = Math.max(0, (Date.parse(dateStr) - Date.parse(deck.from)) / 86_400_000);
  const rng = mulberry32(dateToSeed(dateStr));
  return deck
    .on(day)
    .map(([hero1, hero2, wins1, wins2, draws]): MatchupRound => {
      const games = wins1 + wins2 + draws;
      const sides = [
        { hero: hero1, winRate: percent(wins1, games) },
        { hero: hero2, winRate: percent(wins2, games) },
      ];
      const [left, right] = rng() > 0.5 ? sides.reverse() : sides;
      return {
        hero1: left.hero,
        hero2: right.hero,
        hero1WinRate: left.winRate,
        hero2WinRate: right.winRate,
        totalGames: games,
      };
    })
    .sort((a, b) => Math.abs(b.hero1WinRate - b.hero2WinRate) - Math.abs(a.hero1WinRate - a.hero2WinRate));
}
