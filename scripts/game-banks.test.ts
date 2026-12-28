import { test } from "node:test";
import assert from "node:assert/strict";
import { fitsAt } from "../src/lib/timeline/placement";
import { TIMELINE_ITEMS } from "../src/lib/timeline/item-bank";
import { TRIVIA_QUESTIONS } from "../src/lib/trivia/question-bank";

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
