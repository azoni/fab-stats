import { mulberry32, dateToSeed, seededShuffle } from "@/lib/fabdoku/seeded-random";
import { dealer, DEALT_FROM } from "@/lib/games/deal";
import { WORD_BANK } from "./word-bank";
import { generateGrid, buildPuzzle } from "./grid-generator";
import type { CrosswordPuzzle, WordEntry } from "./types";

const puzzleCache = new Map<string, CrosswordPuzzle>();

// Crossword-friendly lengths (3-7 for a compact grid). New words go to the end of the bank, and into
// an era of their own (see `dealer()`).
const eligible = WORD_BANK.slice(0, 1710).filter((w) => w.word.length >= 3 && w.word.length <= 7);

/** The 40 words a day's puzzle is made of: 20 from the names of cards, and 20 heroes, keywords and the like. */
const decks = [true, false].map((ofCards, i) =>
  dealer({
    eras: [
      { from: DEALT_FROM, keys: eligible.filter((w) => (w.category === "cardword") === ofCards).map((w) => w.word) },
    ],
    perDay: 20,
    seed: 4 + i,
  }),
);

function dealWords(dateStr: string, rng: () => number): WordEntry[] {
  const words = decks.flatMap((deal) => deal(dateStr) as string[]);
  // A word inside another one could come to lie in it, and both would be solved at once
  const hand = new Set(words.filter((word) => !words.some((other) => other !== word && other.includes(word))));
  return seededShuffle(
    eligible.filter((w) => hand.has(w.word)),
    rng,
  );
}

/** How the words were chosen before: from most of the heroes and keywords and some of the cards, every day anew. */
function drawWords(rng: () => number): WordEntry[] {
  // Ensure category diversity: prioritize FaB-themed categories, limit generic words
  const FAB_CATEGORIES = new Set(["hero", "keyword", "lore", "mechanic", "talent", "class", "type", "general", "card"]);
  const categories = [...new Set(eligible.map((w) => w.category))];
  const diversePool: typeof eligible = [];
  for (const cat of categories) {
    const catWords = eligible.filter((w) => w.category === cat);
    // Take more from FaB categories, fewer from generic cardwords
    const ratio = FAB_CATEGORIES.has(cat || "") ? 0.7 : 0.15;
    const picked = seededShuffle(catWords, rng).slice(0, Math.max(4, Math.ceil(catWords.length * ratio)));
    diversePool.push(...picked);
  }

  // Deduplicate by word
  const seen = new Set<string>();
  return diversePool.filter((w) => {
    if (seen.has(w.word)) return false;
    seen.add(w.word);
    return true;
  });
}

export function generateDailyPuzzle(dateStr: string): CrosswordPuzzle {
  const cached = puzzleCache.get(dateStr);
  if (cached) return cached;

  const seed = dateToSeed(dateStr);
  const rng = mulberry32(seed);
  const words = dateStr < DEALT_FROM ? drawWords(rng) : dealWords(dateStr, rng);
  const gridState = generateGrid(words, rng, 8, 12, 80);

  if (gridState && gridState.placements.length >= 5) {
    const puzzle = buildPuzzle(gridState, dateStr);
    puzzleCache.set(dateStr, puzzle);
    return puzzle;
  }

  // Fallback: try with full pool and larger grid
  const fallbackRng = mulberry32(seed + 1);
  const fallbackGrid = generateGrid(eligible, fallbackRng, 9, 10, 100);

  if (fallbackGrid && fallbackGrid.placements.length >= 4) {
    const puzzle = buildPuzzle(fallbackGrid, dateStr);
    puzzleCache.set(dateStr, puzzle);
    return puzzle;
  }

  // Ultimate fallback: just use first few words in a simple layout
  const ufRng = mulberry32(seed + 2);
  const simpleGrid = generateGrid(eligible, ufRng, 10, 8, 200);
  const puzzle = buildPuzzle(simpleGrid!, dateStr);
  puzzleCache.set(dateStr, puzzle);
  return puzzle;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
