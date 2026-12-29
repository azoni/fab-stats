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

test("a store is one store however it is spelled, and an event title is none", () => {
  const at = (venue: string, count: number) =>
    wins("2026-05-01", count).map((m, i) => ({ ...m, id: `${venue}-${i}`, venue }));
  const stats = computeWrappedStats([
    ...at("Example Games", 2),
    ...at("EXAMPLE  GAMES (1234567)", 3),
    ...at("Riverside Hobbies", 4),
    ...at("Road to Nationals Example Town", 6),
    match("2026-05-02", "Round 1", Bye, { venue: "Bye Town Games" }),
  ]);
  assert.equal(stats.stores, 2);
  assert.deepEqual(stats.homeVenue, { name: "Example Games", matches: 5, winRate: 100 });
});

test("a hero who only had a bye wasn't played", () => {
  const stats = computeWrappedStats([
    ...wins("2026-05-01", 5),
    match("2026-05-02", "Round 1", Bye, { heroPlayed: "Dash I/O" }),
  ]);
  assert.equal(stats.heroesPlayed, 1);
  assert.deepEqual(
    stats.heroes.map((h) => h.name),
    ["Fang"],
  );
});
