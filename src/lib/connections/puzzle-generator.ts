import { CONNECTIONS_PUZZLES } from "./puzzle-bank";
import { dealer, DEALT_FROM } from "@/lib/games/deal";
import { dateToSeed, mulberry32, seededShuffle } from "@/lib/games/seeded-random";
import type { ConnectionsPuzzle } from "./types";

export const MAX_MISTAKES = 4;

/** New puzzles go to the end of the bank, and into an era of their own (see `dealer()`). */
const FIRST_PUZZLES = CONNECTIONS_PUZZLES.slice(0, 81).map(({ id }) => id);

const deal = dealer({
  eras: [{ from: DEALT_FROM, keys: FIRST_PUZZLES }],
  before: (dateStr) => [FIRST_PUZZLES[Math.floor(mulberry32(dateToSeed(dateStr))() * FIRST_PUZZLES.length)]],
  seed: 1,
});

export function generateDailyPuzzle(dateStr: string): ConnectionsPuzzle {
  const [today] = deal(dateStr);
  return CONNECTIONS_PUZZLES.find(({ id }) => id === today)!;
}

/** Get all 16 words shuffled for display */
export function getShuffledWords(puzzle: ConnectionsPuzzle, dateStr: string): string[] {
  const seed = dateToSeed(dateStr);
  const rng = mulberry32(seed);
  // Burn the first random (used for puzzle selection)
  rng();
  const allWords = puzzle.groups.flatMap((g) => [...g.words]);
  return seededShuffle(allWords, rng);
}
