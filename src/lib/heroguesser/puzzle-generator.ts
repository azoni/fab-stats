import { dealer, DEALT_FROM } from "@/lib/games/deal";
import { frozenHeroesFor } from "@/lib/games/frozen-pool";
import { getTodayDateStr } from "@/lib/fabdoku/puzzle-generator";
import type { HeroInfo } from "@/types";
import { mulberry32, dateToSeed } from "@/lib/games/seeded-random";
import type { Clue, Trait } from "./types";

// Pull from the FROZEN pool for the puzzle's date, not the live hero list — the daily
// answer is chosen by indexing into this pool, so its size/order must not shift when the
// card package adds heroes (that would silently rewrite every past day's answer). The pool
// is date-gated: new heroes only appear from the cutover onward. See lib/games/frozen-pool.ts.
// Filter to heroes with life + intellect defined (needed for meaningful clues).
const poolCache = new Map<HeroInfo[], { pool: HeroInfo[]; byName: Map<string, HeroInfo> }>();
function heroPoolFor(dateStr: string) {
  const frozen = frozenHeroesFor(dateStr);
  let entry = poolCache.get(frozen);
  if (!entry) {
    const pool = frozen.filter((h) => h.life != null && h.intellect != null);
    entry = { pool, byName: new Map(pool.map((h) => [h.name, h])) };
    poolCache.set(frozen, entry);
  }
  return entry;
}

/** Every clue about these is the same as about another one of them. They can be guessed, but they're never the answer. */
const ALIKE = new Set([
  "Betsy",
  "Bolfar, Bear Hands",
  "Enigma",
  "Enigma, New Moon",
  "Groundbreaker Crix",
  "Ira, Crimson Haze",
  "Kassai",
  "Katsu",
  "Maxx 'The Hype' Nitro",
  "Maxx Nitro",
  "Olympia",
  "Professor Teklovossen",
  "Teklovossen",
  "Teklovossen, Esteemed Magnate",
  "Victor Goldmane",
  "Victor Goldmane, Match Fixer",
]);

const answersFrom = (from: string) => ({
  from,
  keys: heroPoolFor(from)
    .pool.map((h) => h.name)
    .filter((name) => !ALIKE.has(name)),
});

const deal = dealer({
  // A new pool gets a line here, or its heroes never become the answer
  eras: [answersFrom(DEALT_FROM)],
  before: (dateStr) => {
    const { pool } = heroPoolFor(dateStr);
    return [pool[Math.floor(mulberry32(dateToSeed(dateStr))() * pool.length)].name];
  },
  seed: 3,
});

export function generateDailyHero(dateStr: string): HeroInfo {
  const [name] = deal(dateStr) as string[];
  return heroPoolFor(dateStr).byName.get(name)!;
}

/** Close is when one of several is right. */
function compareLists(guess: string[], answer: string[], between = ", "): Clue {
  const shared = guess.filter((x) => answer.includes(x)).length;
  return {
    result: shared === guess.length && shared === answer.length ? "correct" : shared > 0 ? "close" : "wrong",
    text: guess.join(between) || "None",
  };
}

/** Close is when it's off by no more than `near`. */
function compareNumbers(guess = 0, answer = 0, near: number): Clue {
  if (guess === answer) return { result: "correct", text: String(guess) };
  return {
    result: Math.abs(guess - answer) <= near ? "close" : "wrong",
    text: String(guess),
    arrow: answer > guess ? "up" : "down",
  };
}

const age = (hero: HeroInfo) => (hero.young ? "Young" : "Adult");

/** Of the formats only those that people play with a deck of their own */
const FORMATS = { "Classic Constructed": "CC", Blitz: "Blitz", "Living Legend": "LL" };
const formats = (hero: HeroInfo) =>
  Object.entries(FORMATS).flatMap(([format, short]) => (hero.legalFormats.includes(format) ? [short] : []));

export function compareHeroes(guess: HeroInfo, answer: HeroInfo): Record<Trait, Clue> {
  return {
    class: compareLists(guess.classes, answer.classes),
    talent: compareLists(guess.talents, answer.talents),
    age: { result: age(guess) === age(answer) ? "correct" : "wrong", text: age(guess) },
    life: compareNumbers(guess.life, answer.life, 5),
    intellect: compareNumbers(guess.intellect, answer.intellect, 1),
    formats: compareLists(formats(guess), formats(answer), "/"),
    debut: compareNumbers(guess.debut, answer.debut, 1),
  };
}

/** The guessable pool for a puzzle date (defaults to today's puzzle). */
export function getHeroPool(dateStr: string = getTodayDateStr()): HeroInfo[] {
  return heroPoolFor(dateStr).pool;
}

/** Resolve a guessed hero name against the FROZEN pool so a guess is compared with the
 *  same (frozen) attributes as the answer — otherwise a hero whose legal formats the card
 *  package later changed would score its format clue inconsistently. */
export function getPoolHero(name: string, dateStr: string = getTodayDateStr()): HeroInfo | undefined {
  return heroPoolFor(dateStr).byName.get(name);
}
