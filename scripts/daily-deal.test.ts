import assert from "node:assert/strict";
import test from "node:test";
import { CONNECTIONS_PUZZLES } from "../src/lib/connections/puzzle-bank";
import { generateDailyPuzzle as connections } from "../src/lib/connections/puzzle-generator";
import { generateDailyPuzzle as crossword } from "../src/lib/crossword/puzzle-generator";
import { WORD_BANK } from "../src/lib/crossword/word-bank";
import { getDateOffset } from "../src/lib/games/date";
import { dealer, DEALT_FROM } from "../src/lib/games/deal";
import { generateDailyHero } from "../src/lib/heroguesser/puzzle-generator";
import { TIMELINE_ITEMS } from "../src/lib/timeline/item-bank";
import { generateDailyTimeline } from "../src/lib/timeline/puzzle-generator";
import { TRIVIA_QUESTIONS } from "../src/lib/trivia/question-bank";
import { generateDailyQuestions } from "../src/lib/trivia/puzzle-generator";

type Entry = string | number;
const ids = (entries: { id: number }[]): Entry[] => entries.map(({ id }) => id);

/** What each game shows on a day, and after how many days at the earliest it shows something again. */
const GAMES = {
  connections: { on: (day: string): Entry[] => [connections(day).id], rest: 60 },
  heroGuesser: { on: (day: string): Entry[] => [generateDailyHero(day).name], rest: 102 },
  trivia: { on: (day: string) => ids(generateDailyQuestions(day)), rest: 30 },
  timeline: { on: (day: string) => ids(generateDailyTimeline(day)), rest: 40 },
  crossword: { on: (day: string): Entry[] => crossword(day).words.map((w) => w.word), rest: 12 },
};

const days = (from: string, count: number) => Array.from({ length: count }, (_, i) => getDateOffset(from, i));

/** Days between two times the same entry came up, the fewest first. */
function rests(on: (day: string) => Entry[], from: string, count: number): number[] {
  const last = new Map<Entry, number>();
  const found: number[] = [];
  days(from, count).forEach((day, i) => {
    for (const entry of on(day)) {
      if (last.has(entry)) found.push(i - last.get(entry)!);
      last.set(entry, i);
    }
  });
  return found.sort((a, b) => a - b);
}

for (const [game, { on, rest }] of Object.entries(GAMES)) {
  test(`${game}: nothing comes back before the others have had their turn`, () => {
    const [soonest] = rests(on, DEALT_FROM, 400);
    assert.ok(soonest >= rest, `something was back after ${soonest} days`);
  });
}

test("what the last days before brought doesn't come back at once", () => {
  for (const { on } of [GAMES.connections, GAMES.heroGuesser, GAMES.trivia, GAMES.timeline]) {
    const before = new Set(days(getDateOffset(DEALT_FROM, -28), 28).flatMap(on));
    for (const entry of days(DEALT_FROM, 14).flatMap(on)) assert.ok(!before.has(entry), `${entry}`);
  }
});

// Something new in a bank needs an era of its own: without one it never comes up, and in an
// existing one it changes what people have played. See dealer().
test("everything in the banks gets its turn", () => {
  const year = days(DEALT_FROM, 365);
  assert.deepEqual(new Set(year.flatMap(GAMES.connections.on)), new Set(ids(CONNECTIONS_PUZZLES)));
  assert.deepEqual(new Set(year.flatMap(GAMES.trivia.on)), new Set(ids(TRIVIA_QUESTIONS)));
  assert.deepEqual(new Set(year.flatMap(GAMES.timeline.on)), new Set(ids(TIMELINE_ITEMS)));
  assert.equal(WORD_BANK.length, 1710);
});

// What people have played stays. The days from DEALT_FROM on may only change while that day is in the future.
test("puzzles stay what they are", () => {
  const PUZZLES = [
    [
      "2026-12-20",
      9,
      "Blaze, Firemind",
      [7, 183, 57, 109, 130],
      [297, 282, 309, 87, 270],
      "COUNTER INFECT MARKED LUTE",
    ],
    [
      "2027-01-04",
      61,
      "Rhinar, Reckless Rampage",
      [69, 135, 162, 14, 82],
      [152, 65, 181, 266, 164],
      "RIPTIDE CROSS BINGO",
    ],
    ["2027-01-05", 18, "Arakni, Marionette", [128, 100, 64, 20, 184], [63, 321, 350, 100, 159], "HOST SANDS WAVES NUU"],
    ["2027-01-06", 21, "Lyath Goldmane", [81, 174, 11, 143, 52], [30, 133, 24, 268, 173], "CHAIN DAWN CENIPAI HUG"],
    [
      "2027-04-20",
      25,
      "Zen, Tamer of Purpose",
      [89, 130, 35, 75, 166],
      [222, 136, 187, 248, 65],
      "HMS DEPTHS PUMP TIDE",
    ],
  ] as const;
  for (const [day, puzzle, hero, questions, events, words] of PUZZLES) {
    assert.deepEqual(GAMES.connections.on(day), [puzzle], day);
    assert.deepEqual(GAMES.heroGuesser.on(day), [hero], day);
    assert.deepEqual(GAMES.trivia.on(day), questions, day);
    assert.deepEqual(GAMES.timeline.on(day), events, day);
    assert.ok(GAMES.crossword.on(day).join(" ").startsWith(words), day);
  }
});

test("no crossword has a word inside another one", () => {
  for (const day of days(DEALT_FROM, 200)) {
    const words = crossword(day).words.map((w) => w.word);
    for (const word of words) assert.ok(!words.some((w) => w !== word && w.includes(word)), `${day}: ${word}`);
    assert.ok(words.length >= 6, day);
  }
});

test("a new era leaves the days before it alone, and knows what they brought", () => {
  const old = { from: "2027-01-01", keys: ["a", "b", "c", "d", "e", "f", "g", "h"] };
  const one = dealer({ eras: [old], seed: 1 });
  const two = dealer({ eras: [old, { from: "2027-03-01", keys: [...old.keys, ..."ijklmnopqrstuvwxyz"] }], seed: 1 });
  const before = days("2027-01-01", 59);
  assert.deepEqual(before.map(two), before.map(one));
  // The 18 new letters come first, then those that rested the longest
  const first = days("2027-03-01", 26).flatMap(two);
  assert.deepEqual(new Set(first.slice(0, 18)), new Set("ijklmnopqrstuvwxyz"));
  assert.deepEqual(first.slice(18), days("2027-02-21", 8).flatMap(one));
});
