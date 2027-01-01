/**
 * What opponents' records tell about somebody who never imported anything. All names and numbers
 * here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readGemId, sumUp, type OpponentsRecord } from "../src/lib/known-matches";
import { MatchResult } from "../src/types";

const { Win, Loss, Draw, Bye } = MatchResult;
const record = (by: string, date: string, result: MatchResult, notes = "Armory Example Town | Round 1") =>
  ({ by, date, result, notes }) satisfies OpponentsRecord;

test("a GEM ID is found in what people type or paste", () => {
  assert.equal(readGemId("12345678"), "12345678");
  assert.equal(readGemId(" 1234 5678 "), "12345678");
  assert.equal(readGemId("GEM ID: 12345678"), "12345678");
  assert.equal(readGemId("Example, Sam (12345678)"), "12345678");
  assert.equal(readGemId("54321"), "54321"); // some early players have a short one
  for (const wrong of ["", "sam", "123", "sam@example.com", "1234567890123456"]) assert.equal(readGemId(wrong), null);
});

test("what an opponent won, this player lost", () => {
  const known = sumUp([
    record("sam", "2026-03-01", Win),
    record("alex", "2026-03-01", Loss, "Armory Example Town | Round 2"),
    record("robin", "2026-03-08", Loss),
    record("robin", "2026-03-15", Draw),
  ])!;
  assert.deepEqual([known.wins, known.losses, known.draws, known.matches], [2, 1, 1, 4]);
  assert.equal(known.opponents, 3);
});

test("an event counts once, whoever was there, and two on one day are two", () => {
  const known = sumUp([
    record("sam", "2026-03-01", Win, "Armory Example Town | Round 1"),
    record("alex", "2026-03-01", Loss, "ARMORY Example Town | Round 2"),
    record("robin", "2026-03-01", Loss, "SUN | 2:00PM | Blitz | Round 1"),
    record("kim", "2026-03-01", Loss, "SUN | 2:00PM | Blitz | Round 2 | Rating: +12"),
    record("sam", "2026-04-01", Win, "Armory Example Town | Round 1"),
  ])!;
  assert.equal(known.events, 3);
});

test("the years are those the matches were played in", () => {
  const known = sumUp([
    record("sam", "2024-12-31", Win),
    record("sam", "2026-01-01", Win),
    record("alex", "2026-05-01", Loss),
  ])!;
  assert.deepEqual(known.years, { "2024": 1, "2026": 2 });
});

test("a match without a day, or from before the game came out, counts but is in no year", () => {
  const without = { by: "alex", result: Loss, notes: "Armory Example Town | Round 2" } as unknown as OpponentsRecord;
  const known = sumUp([
    record("sam", "", Win),
    without,
    record("kim", "2006-05-01", Win),
    record("robin", "2026-05-01", Loss),
  ])!;
  assert.equal(known.matches, 4);
  assert.deepEqual(known.years, { "2026": 1 });
  assert.deepEqual(sumUp([record("sam", "", Win)])!.years, {});
});

test("nothing known is no answer, not zero matches", () => {
  assert.equal(sumUp([]), null);
  assert.equal(sumUp([record("sam", "2026-03-01", Bye)]), null);
});

test("the answer holds totals and nothing that names anybody", () => {
  const known = sumUp([record("uid-of-sam", "2026-03-01", Win, "Armory Secret Cellar | Round 1")])!;
  assert.deepEqual(Object.keys(known).sort(), ["draws", "events", "losses", "matches", "opponents", "wins", "years"]);
  assert.doesNotMatch(JSON.stringify(known), /sam|secret|armory/i);
});
