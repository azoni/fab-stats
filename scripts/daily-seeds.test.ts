import assert from "node:assert/strict";
import test from "node:test";
import { dateToSeed } from "../src/lib/games/seeded-random";

function* days(from: string, count: number) {
  for (let i = 0; i < count; i++) yield new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10);
}

test("no two days share a daily puzzle", () => {
  const seen = new Map<number, string>();
  for (const day of days("2026-03-01", 20 * 365)) {
    const seed = dateToSeed(day);
    assert.equal(seen.get(seed), undefined, `${day} repeats ${seen.get(seed)}`);
    seen.set(seed, day);
  }
});

test("puzzles up to the end of 2026 keep their seed", () => {
  for (const day of days("2026-03-01", 306)) {
    const [y, m, d] = day.split("-").map(Number);
    assert.equal(dateToSeed(day), Math.imul(y * 367 + m * 31 + d, 2654435761) | 0, day);
  }
  assert.equal([...days("2026-03-01", 306)].at(-1), "2026-12-31");
});
