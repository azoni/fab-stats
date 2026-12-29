/**
 * The year in review: which year it opens with, and what it counts.
 * Run with `tsx scripts/wrapped.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import {
  computeWrappedStats,
  getDefaultWrappedYear,
  getWrappedHighlights,
  getWrappedSeason,
  getWrappedYears,
} from "@/lib/wrapped";

const { Win, Loss, Bye } = MatchResult;

let id = 0;
function match(date: string, round: string, result: MatchResult, fields: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: String(++id),
    date,
    heroPlayed: "Fang",
    opponentHero: "Aurora",
    opponentName: `Opponent ${id}`,
    result,
    format: GameFormat.ClassicConstructed,
    eventType: "ProQuest",
    notes: `ProQuest Example Town | ${round}`,
    source: "extension",
    createdAt: "2026-11-02T12:00:00.000Z",
    ...fields,
  };
}
const wins = (date: string, count: number) =>
  Array.from({ length: count }, (_, i) => match(date, `Round ${i + 1}`, Win));

const december = new Date("2026-12-27T12:00:00Z");
const january = new Date("2027-01-03T12:00:00Z");
const march = new Date("2027-03-01T12:00:00Z");

test("a year needs five played matches, and a year still to come doesn't count", () => {
  const matches = [
    ...wins("2024-05-01", 5),
    ...wins("2025-05-01", 4),
    match("2025-05-01", "Round 5", Bye),
    ...wins("2026-05-01", 6),
    ...wins("2065-05-01", 7),
  ];
  assert.deepEqual(getWrappedYears(matches, december), ["2026", "2024"]);
  assert.equal(getDefaultWrappedYear(matches, december), "2026");
});

test("January and February open with the year that just ended", () => {
  const matches = [...wins("2026-05-01", 6), ...wins("2027-01-02", 6)];
  assert.equal(getDefaultWrappedYear(matches, january), "2026");
  assert.equal(getDefaultWrappedYear(matches, march), "2027");
  assert.deepEqual(getWrappedYears(matches, january), ["2027", "2026"]);
});

test("a few matches early in the year don't hide the year before", () => {
  const matches = [...wins("2026-05-01", 6), ...wins("2027-03-01", 2)];
  assert.equal(getDefaultWrappedYear(matches, march), "2026");
});

test("a player without matches gets this year", () => {
  assert.equal(getDefaultWrappedYear([], december), "2026");
});

test("the home page offers the review in December and January", () => {
  assert.equal(getWrappedSeason(new Date("2026-11-30T23:59:59Z")), null);
  assert.equal(getWrappedSeason(new Date("2026-12-01T00:00:00Z")), "2026");
  assert.equal(getWrappedSeason(new Date("2027-01-31T23:59:59Z")), "2026");
  assert.equal(getWrappedSeason(new Date("2027-02-01T00:00:00Z")), null);
});

test("the picture tells the proudest things first, and names nobody", () => {
  const final = ["Round P1", "Round P2", "Round P3"].map((round) => match("2026-05-01", round, Win));
  const tournament = computeWrappedStats([...wins("2026-05-01", 5), ...final, match("2026-06-01", "Round 1", Loss)]);
  assert.deepEqual(getWrappedHighlights(tournament), [
    { label: "Event win", value: "1" },
    { label: "Top 8", value: "1" },
    { label: "Best streak", value: "8 wins" },
    { label: "Opponents", value: "9" },
  ]);

  // Someone who lost every match at one store has something to show as well
  const armory = Array.from({ length: 5 }, (_, i) =>
    match("2026-03-07", `Round ${i + 1}`, Loss, { opponentName: "Robin Example", venue: "Example Games", eventType: "Armory" }),
  );
  const highlights = getWrappedHighlights(computeWrappedStats(armory));
  assert.deepEqual(highlights, [
    { label: "Opponents", value: "1" },
    { label: "Busiest month", value: "Mar" },
    { label: "Main format", value: "CC" },
    { label: "Formats", value: "1" },
  ]);
  assert.doesNotMatch(JSON.stringify(highlights), /Robin|Example/);
});

test("byes are in none of the counts", () => {
  const stats = computeWrappedStats([
    ...wins("2026-05-01", 5),
    match("2026-05-01", "Round 6", Bye),
    match("2026-05-01", "Round 7", Bye, { format: GameFormat.Blitz }),
  ]);
  assert.equal(stats.totalMatches, 5);
  assert.deepEqual(stats.formatBreakdown, [{ name: GameFormat.ClassicConstructed, count: 5 }]);
  assert.equal(stats.favoriteFormat?.count, 5);
});

test("a top finish counts for every stage it reached, however GEM names the round", () => {
  const lostFinal = ["Round P1", "Round P2"].map((round) => match("2026-05-01", round, Win));
  lostFinal.push(match("2026-05-01", "Round P3", Loss));
  const lostQuarterfinal = [match("2026-06-01", "Top 8", Loss)];
  const { playoffAppearances } = computeWrappedStats([
    ...wins("2026-05-01", 5),
    ...lostFinal,
    ...wins("2026-06-01", 5),
    ...lostQuarterfinal,
    ...wins("2026-07-01", 5),
  ]);
  assert.deepEqual(playoffAppearances, { top8: 2, top4: 1, finals: 1, titles: 0 });
});

test("the rival is faced most often, the nemesis usually wins", () => {
  const against = (opponentName: string, results: MatchResult[]) =>
    results.map((result, i) => match(`2026-0${i + 1}-01`, "Round 1", result, { opponentName }));
  const stats = computeWrappedStats([
    ...against("Robin Example", [Win, Win, Loss, Win, Loss]),
    ...against("Sam Example", [Loss, Loss, Win]),
    ...against("Kim Example", [Loss, Loss]),
  ]);
  assert.deepEqual(stats.rival, { name: "Robin Example", matches: 5, wins: 3, losses: 2 });
  assert.equal(stats.nemesis?.name, "Sam Example");
  assert.equal(stats.nemesis?.losses, 2);
});

test("nobody is a nemesis to a player who beats everyone", () => {
  const stats = computeWrappedStats(
    ["01", "02", "03"].map((month) => match(`2026-${month}-01`, "Round 1", Win, { opponentName: "Robin Example" })),
  );
  assert.equal(stats.nemesis, null);
  assert.equal(stats.rival?.name, "Robin Example");
});
