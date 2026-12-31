// The last 7 and 30 days of a player, and who is on the weekly and monthly rankings.
import assert from "node:assert/strict";
import { test } from "node:test";
import { countRecent } from "../src/lib/recent-numbers";
import { isThisMonth, isThisWeek, localDateStr } from "../src/lib/rolling-windows";
import { computeUserRanksByTab } from "../src/lib/leaderboard-ranks";
import type { LeaderboardEntry, MatchRecord } from "../src/types";

const match = (daysAgo: number, result = "win", more: Partial<MatchRecord> = {}) =>
  ({
    date: localDateStr(daysAgo),
    result,
    heroPlayed: "Fang, Dracai of Blades",
    format: "Classic Constructed",
    ...more,
  }) as MatchRecord;
const old = (n: number) => Array.from({ length: n }, () => match(200));

test("counts the last 7 and 30 days up to tomorrow, without byes", () => {
  const matches = [
    match(-2), // a mistyped date
    match(-1), // it's already tomorrow where this was played
    match(0, "loss"),
    match(3, "bye"),
    match(7),
    match(8),
    match(30, "draw"),
    match(31),
  ];
  const n = countRecent(matches, matches.length);
  assert.equal(n.weeklyMatches, 3);
  assert.equal(n.weeklyWins, 2);
  assert.equal(n.monthlyMatches, 5);
  assert.equal(n.monthlyWins, 3);
  assert.equal(n.monthlyWinRate, 60);
  assert.equal(n.weekStart, localDateStr(7));
  assert.equal(n.monthStart, localDateStr(30));
});

test("the server's 30 days give the same numbers as the player's whole list", () => {
  const recent = [match(1), match(2, "loss"), match(12, "win", { heroPlayed: "Unknown" }), match(20, "bye")];
  const all = [...recent, ...old(40)];
  assert.deepEqual(countRecent(recent, all.length), countRecent(all, all.length));
});

test("splits the heroes by format and event type", () => {
  const armory = { notes: "Armory Event | Round 1" };
  const matches = [
    match(1, "win", armory),
    match(1, "loss", armory),
    match(2, "win", { heroPlayed: "Rated" }),
    ...old(9),
  ];
  assert.deepEqual(countRecent(matches, matches.length).weeklyHeroBreakdown, [
    { hero: "Fang, Dracai of Blades", format: "Classic Constructed", eventType: "Armory", matches: 2, wins: 1 },
  ]);
});

test("a whole history with the date of its import is no busy week", () => {
  const imported = Array.from({ length: 60 }, () => match(0));
  const n = countRecent(imported, 60);
  assert.equal(n.weeklyMatches, 0);
  assert.equal(n.monthlyMatches, 0);
  // Somebody who has just started playing did play that much.
  assert.equal(countRecent(imported.slice(0, 12), 12).weeklyMatches, 12);
});

test("numbers count as current for two more days, not longer", () => {
  assert.ok(isThisWeek(localDateStr(6))); // written where it's already tomorrow
  assert.ok(isThisWeek(localDateStr(9)));
  assert.ok(!isThisWeek(localDateStr(10)));
  assert.ok(isThisMonth(localDateStr(32)));
  assert.ok(!isThisMonth(localDateStr(33)));
  assert.ok(!isThisWeek(undefined) && !isThisMonth(""));
});

test("the rankings list whoever played, not whoever came today", () => {
  const entry = (userId: string, weekStart: string, weeklyMatches: number) =>
    ({
      userId,
      weekStart,
      monthStart: localDateStr(31),
      weeklyMatches,
      weeklyWins: 1,
      monthlyMatches: weeklyMatches,
      monthlyWins: 1,
      monthlyWinRate: 50,
      totalMatches: 100,
    }) as LeaderboardEntry;
  const entries = [
    entry("today", localDateStr(7), 3),
    entry("yesterday", localDateStr(8), 9),
    entry("nothing", localDateStr(7), 0),
  ];
  const ranks = (uid: string) =>
    computeUserRanksByTab(entries, uid, ["weeklymatches", "monthlymatches", "monthlywinrate"]);
  assert.deepEqual(
    [...ranks("yesterday")],
    [
      ["weeklymatches", 1],
      ["monthlymatches", 1],
      ["monthlywinrate", 1],
    ],
  );
  assert.deepEqual(
    [...ranks("today")],
    [
      ["weeklymatches", 2],
      ["monthlymatches", 2],
    ],
  );
  assert.deepEqual([...ranks("nothing")], []);
});
