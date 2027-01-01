import assert from "node:assert/strict";
import test from "node:test";
import { getDateOffset } from "../src/lib/games/date";
import { DEALT_FROM } from "../src/lib/games/deal";
import { searchHeroes } from "../src/lib/heroes";
import { compareHeroes, generateDailyHero, getHeroPool, getPoolHero } from "../src/lib/heroguesser/puzzle-generator";
import { TRAITS } from "../src/lib/heroguesser/types";

const hero = (name: string) => getPoolHero(name, DEALT_FROM)!;

test("a clue says what the guess has, and where the answer is from there", () => {
  const clues = compareHeroes(hero("Bravo"), hero("Oldhim, Grandfather of Eternity"));
  assert.deepEqual(clues.class, { result: "correct", text: "Guardian" });
  assert.deepEqual(clues.talent, { result: "wrong", text: "None" });
  assert.deepEqual(clues.age, { result: "wrong", text: "Young" });
  assert.deepEqual(clues.life, { result: "wrong", text: "20", arrow: "up" });
  assert.deepEqual(clues.intellect, { result: "correct", text: "4" });
  assert.deepEqual(clues.debut, { result: "wrong", text: "2019", arrow: "up" });
});

test("one of several is close, all of them are right", () => {
  const ice = hero("Oldhim"); // Earth, Elemental, Ice
  assert.equal(compareHeroes(hero("Iyslander"), ice).talent.result, "close");
  assert.equal(compareHeroes(hero("Oldhim, Grandfather of Eternity"), ice).talent.result, "correct");
  assert.equal(compareHeroes(hero("Bravo"), ice).talent.result, "wrong");
});

test("a row that is right everywhere is the answer", () => {
  const isTwin = (a: string, b: string) => {
    const clues = compareHeroes(hero(a), hero(b));
    return a !== b && TRAITS.every((trait) => clues[trait].result === "correct");
  };
  const pool = getHeroPool(DEALT_FROM).map((h) => h.name);
  const answers = new Set(Array.from({ length: 365 }, (_, i) => generateDailyHero(getDateOffset(DEALT_FROM, i)).name));
  for (const answer of answers)
    assert.equal(
      pool.find((name) => isTwin(name, answer)),
      undefined,
      answer,
    );
  // And only for that reason a hero never is the answer
  for (const name of pool) assert.ok(answers.has(name) || pool.some((other) => isTwin(other, name)), name);
});

test("heroes are found as people type them", () => {
  const first = (typed: string) => searchHeroes(typed)[0]?.name;
  assert.equal(first("bravo showstopper"), "Bravo, Showstopper");
  assert.equal(first("Bravo, Sho"), "Bravo, Showstopper");
  assert.equal(first("jarl vetreidi"), "Jarl Vetreiði");
  assert.equal(first("iron maiden"), "Vynnset, Iron Maiden");
  assert.equal(first("ira"), "Ira, Crimson Haze"); // Before names that only contain it
  assert.ok(searchHeroes("ninja").every((h) => h.classes.includes("Ninja")));
  assert.deepEqual(searchHeroes("no such hero"), []);
});
