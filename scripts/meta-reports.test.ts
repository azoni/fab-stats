/** Run with `tsx scripts/meta-reports.test.ts`; no Firebase or browser required. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeaderboardEntry } from "@/types";
import { computeMetaReport } from "@/lib/meta-reports";
import { computeMetaStats } from "@/lib/meta-stats";
import { getMonthStart, getWeekStart, getWindowEnd, localDateStr } from "@/lib/rolling-windows";

/** A player with one match per date, all won, on one hero. */
function player(userId: string, hero: string, dates: string[]): LeaderboardEntry {
  return {
    userId,
    heroBreakdownDetailed: [
      { hero, format: "Classic Constructed", eventType: "Armory", matches: dates.length, wins: dates.length, dates },
    ],
  } as unknown as LeaderboardEntry;
}

const share = (list: { hero: string; metaShare: number }[]) =>
  Object.fromEntries(list.map((h) => [h.hero, Math.round(h.metaShare)]));

// This week: Fang 3, Levia 1. The weeks before: Fang 1, Levia 7. A year ago: Levia 8.
const entries = [
  player("a", "Fang", [1, 2, 3, 20].map(localDateStr)),
  player("b", "Levia", [2, 10, 11, 12, 13, 14, 15, 16].map(localDateStr)),
  player("c", "Levia", [400, 401, 402, 403, 404, 405, 406, 407].map(localDateStr)),
];

test("the report has each hero's share of the week and of the month", () => {
  const report = computeMetaReport(entries, undefined, getWeekStart(), getMonthStart());
  assert.deepEqual(share(report.current), { Fang: 75, Levia: 25 });
  assert.deepEqual(share(report.previous), { Levia: 67, Fang: 33 });
  assert.deepEqual(report.emerging.map((m) => m.hero), ["Fang"]);
  assert.deepEqual(report.declining.map((m) => m.hero), ["Levia"]);
});

test("without an earlier date the comparison is with all time", () => {
  const report = computeMetaReport(entries, undefined, getMonthStart());
  assert.deepEqual(share(report.previous), { Levia: 80, Fang: 20 });
});

test("a mistyped year far in the future doesn't count as this week", () => {
  const typo = [...entries, player("d", "Aurora", ["2065-04-20"])];
  assert.deepEqual(share(computeMetaReport(typo, undefined, getWeekStart(), getMonthStart()).current), { Fang: 75, Levia: 25 });
  // An event in a timezone ahead of the reader's does.
  const ahead = [player("e", "Aurora", [getWindowEnd()])];
  assert.deepEqual(share(computeMetaStats(ahead, undefined, undefined, getWeekStart(), getWindowEnd()).heroStats), { Aurora: 100 });
});
