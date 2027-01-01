import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { getDateOffset, getTodayDateStr } from "../src/lib/games/date";
import { completedOn, isUnderWay, resultOf } from "../src/lib/games/saved";
import { computeStreakFromDates, playedDays, rememberDays } from "../src/lib/games/streak";

/** A browser's storage: its entries are properties too, which is how playedDays() goes through them */
function emptyStorage(): Storage {
  const storage = Object.create({
    getItem: (key: string) => (Object.hasOwn(storage, key) ? storage[key] : null),
    setItem: (key: string, value: string) => void (storage[key] = String(value)),
    removeItem: (key: string) => void delete storage[key],
  });
  return storage;
}

const today = getTodayDateStr();
const daysAgo = (n: number) => getDateOffset(today, -n);
const finish = (slug: string, day: string, more: object = {}) =>
  localStorage.setItem(`${slug}-${day}`, JSON.stringify({ date: day, completed: true, won: true, ...more }));

beforeEach(() => {
  globalThis.localStorage = emptyStorage();
});

describe("days in a row", () => {
  it("counts up to today", () => {
    assert.equal(computeStreakFromDates([today, daysAgo(1), daysAgo(2)]), 3);
  });
  it("isn't over as long as today can still be played", () => {
    assert.equal(computeStreakFromDates([daysAgo(1), daysAgo(2)]), 2);
  });
  it("breaks with a day in between", () => {
    assert.equal(computeStreakFromDates([today, daysAgo(2), daysAgo(3)]), 1);
    assert.equal(computeStreakFromDates([daysAgo(2), daysAgo(3)]), 0);
    assert.equal(computeStreakFromDates([]), 0);
  });
});

describe("days on which something was finished", () => {
  it("come from the results of all games", () => {
    finish("trivia", daysAgo(1));
    finish("fabdoku-card", daysAgo(3));
    finish("rhinarsrampage", daysAgo(2));
    localStorage.setItem(`connections-${today}`, JSON.stringify({ completed: false }));
    localStorage.setItem(`fabdoku-picks-saved-${today}`, "1");
    localStorage.setItem("fab-theme", "daylight");
    assert.deepEqual(playedDays(null), [daysAgo(3), daysAgo(2), daysAgo(1)]);
  });

  it("stay known when a game throws its results away", () => {
    for (let n = 0; n < 12; n++) finish("trivia", daysAgo(n));
    rememberDays(playedDays(null), null);
    for (let n = 8; n < 12; n++) localStorage.removeItem(`trivia-${daysAgo(n)}`);
    assert.equal(computeStreakFromDates(playedDays(null)), 12);
  });

  it("go from a guest to the first account that signs in", () => {
    rememberDays([daysAgo(20), daysAgo(19)], null);
    assert.deepEqual(playedDays("wren"), [daysAgo(20), daysAgo(19)]);
  });

  it("don't go from one account to another", () => {
    rememberDays([daysAgo(20), daysAgo(19)], "wren");
    assert.deepEqual(playedDays("ash"), []);
    // Signed out the browser still shows them, and doesn't forget whose they are
    rememberDays(playedDays(null), null);
    assert.deepEqual(playedDays("ash"), []);
    assert.deepEqual(playedDays("wren"), [daysAgo(20), daysAgo(19)]);
  });

  it("are none in a browser that lets nobody save", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    assert.deepEqual(playedDays("wren"), []);
    rememberDays([today], "wren");
    assert.equal(completedOn("trivia", today), false);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: emptyStorage() });
  });
});

describe("a saved game", () => {
  it("is under way after the first move", () => {
    const save = (slug: string, game: object) => localStorage.setItem(`${slug}-${today}`, JSON.stringify(game));
    save("trivia", { completed: false, answers: [{}] });
    save("crossword", { completed: false, cells: [[{ letter: null }, { letter: null }]], elapsedSeconds: 9 });
    save("matchupmania", { completed: false, currentRound: 0, rounds: [{}] });
    assert.deepEqual(
      ["trivia", "crossword", "matchupmania", "timeline"].map((slug) => isUnderWay(slug, today)),
      [true, false, false, false],
    );
    save("crossword", { completed: false, cells: [[{ letter: null }, { letter: "A" }]], elapsedSeconds: 9 });
    save("matchupmania", { completed: false, currentRound: 1, rounds: [{}] });
    finish("trivia", today);
    assert.deepEqual(
      ["trivia", "crossword", "matchupmania"].map((slug) => isUnderWay(slug, today)),
      [false, true, true],
    );
  });

  it("says how it went", () => {
    const cells = [
      [{ correct: true }, { correct: true }, { correct: false }],
      [{ correct: true }, { correct: true }, { correct: true }],
      [{ correct: true }, { correct: true }, { correct: true }],
    ];
    const told = (slug: string, game: object) => {
      finish(slug, today, game);
      return resultOf(slug, today)?.text;
    };
    assert.equal(told("fabdoku", { won: false, cells }), "8/9");
    assert.equal(told("fabdoku-card", { won: false, cells }), "8/9");
    assert.equal(told("crossword", { elapsedSeconds: 134 }), "2:14");
    assert.equal(told("connections", { mistakes: 0 }), "No mistakes");
    assert.equal(told("connections", { mistakes: 1 }), "1 mistake");
    assert.equal(told("connections", { won: false, mistakes: 4, solvedGroups: [2, 0] }), "2 of 4 groups");
    assert.equal(told("heroguesser", { maxGuesses: 6, guesses: [1, 2, 3] }), "3/6");
    assert.equal(told("heroguesser", { won: false, maxGuesses: 6, guesses: [1, 2, 3, 4, 5, 6] }), "X/6");
    assert.equal(told("matchupmania", { score: 7 }), "7/10");
    assert.equal(told("timeline", { lives: 1 }), "1 life left");
    assert.equal(told("timeline", { won: false, lives: 0 }), "Out of lives");
    assert.equal(told("trivia", { score: 4 }), "4/5");
    assert.equal(told("shadowstrike", { flips: 12, elapsedMs: 65_400 }), "12 flips, 1:05");
  });

  it("is none before it's finished, and has no words if an older version saved it", () => {
    assert.equal(resultOf("trivia", today), null);
    finish("connections", today, { won: false });
    assert.deepEqual(resultOf("connections", today), { won: false, text: "" });
  });
});
