import { test } from "node:test";
import assert from "node:assert/strict";
import { cards } from "@flesh-and-blood/cards";
import { CONNECTIONS_PUZZLES } from "../src/lib/connections/puzzle-bank";
import { WORD_BANK } from "../src/lib/crossword/word-bank";
import { fitsAt } from "../src/lib/timeline/placement";
import { TIMELINE_ITEMS } from "../src/lib/timeline/item-bank";
import { TRIVIA_QUESTIONS } from "../src/lib/trivia/question-bank";
import { ruleFor } from "./connections-rules";

test("Timeline takes events of the same day in either order", () => {
  const placed = ["2020-03-27", "2021-05-07", "2021-05-07", "2024-02-02"];
  const fitting = (date: string) => [0, 1, 2, 3, 4].filter((position) => fitsAt(placed, date, position));
  assert.deepEqual(fitting("2021-05-07"), [1, 2, 3]);
  assert.deepEqual(fitting("2019-10-11"), [0]);
  assert.deepEqual(fitting("2022-06-24"), [3]);
  assert.deepEqual(fitting("2026-02-13"), [4]);
  assert.ok(fitsAt([], "2020-01-01", 0));
});

test("Timeline entries have their own label and a real date", () => {
  assert.equal(new Set(TIMELINE_ITEMS.map((item) => item.id)).size, TIMELINE_ITEMS.length);
  assert.equal(new Set(TIMELINE_ITEMS.map((item) => item.label)).size, TIMELINE_ITEMS.length);
  for (const { label, date } of TIMELINE_ITEMS) assert.equal(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10), date, label);
});

test("Trivia questions have four different answers, one of them marked right", () => {
  for (const { id, options, correctIndex } of TRIVIA_QUESTIONS) {
    assert.equal(new Set(options).size, 4, `question ${id}`);
    assert.ok(correctIndex >= 0 && correctIndex < 4, `question ${id}`);
  }
});

test("Every Connections word fits its own group and none of the others", () => {
  assert.equal(new Set(CONNECTIONS_PUZZLES.map((puzzle) => puzzle.id)).size, CONNECTIONS_PUZZLES.length);
  for (const { id, groups } of CONNECTIONS_PUZZLES) {
    assert.equal(new Set(groups.flatMap((group) => group.words)).size, 16, `puzzle ${id} repeats a word`);
    for (const group of groups) {
      const rule = ruleFor(group.name);
      assert.ok(rule, `puzzle ${id}: no rule for "${group.name}"`);
      for (const word of group.words) assert.ok(rule.fits(word), `puzzle ${id}: ${word} is not one of "${group.name}"`);
      for (const other of groups) {
        if (other === group) continue;
        for (const word of other.words) assert.ok(!rule.touches(word), `puzzle ${id}: ${word} could also be one of "${group.name}"`);
      }
    }
  }
});

test("Crossword clues keep their answer to themselves", () => {
  for (const { word, clue } of WORD_BANK) assert.ok(!clue.toUpperCase().split(/[^A-Z]+/).includes(word), `${word}: ${clue}`);
});

test("Crossword clues give a card its own class and talent", () => {
  const traits = new Map<string, Set<string>>();
  for (const { name, classes, talents } of cards) {
    const known = traits.get(name) ?? new Set<string>();
    for (const trait of [...(classes ?? []), ...(talents ?? [])]) known.add(trait);
    traits.set(name, known);
  }
  const claimable = new Set([...traits.values()].flatMap((known) => [...known]));
  let checked = 0;
  for (const { word, clue } of WORD_BANK) {
    // "___ to the Chase, Assassin attack reaction": the card's name, then what it is.
    const [, name, claim] = clue.match(/^(.*___.*), (.*)$/) ?? [];
    const filled = name?.toLowerCase().replaceAll("___", word.toLowerCase());
    const card = filled && [...traits.keys()].find((known) => known.toLowerCase() === filled);
    if (!card) continue;
    checked++;
    for (const trait of claim.split(/[^A-Za-z]+/)) if (claimable.has(trait)) assert.ok(traits.get(card)?.has(trait), `${word}: ${card} is not ${trait}`);
  }
  assert.ok(checked > 300, `only ${checked} clues name a card`);
});
