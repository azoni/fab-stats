/**
 * All rounds of an event share one date, so anything about streaks has to go by
 * the round as well. Every page used to order matches its own way, and the same
 * player saw a best win streak of 8 on one and 9 on another.
 * Run with `tsx scripts/match-order.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import {
  byTimePlayed,
  computeOpponentStats,
  computeOverallStats,
  computeRollingWinRate,
  computeStreaks,
} from "@/lib/stats";
import { computeEloHistory, computeEloRating } from "@/lib/elo";
import { computeSessionRecap } from "@/lib/session-recap";

const { Win, Loss, Bye } = MatchResult;

function played(date: string, round: string, result: MatchResult, opponentName = "Someone Else"): MatchRecord {
  return {
    id: `${date} ${round}`,
    date,
    heroPlayed: "Fang",
    opponentHero: "Aurora",
    opponentName,
    result,
    format: GameFormat.ClassicConstructed,
    notes: `Armory | Round ${round}`,
    source: "extension",
    // One import saves everything at the same moment.
    createdAt: "2026-11-02T12:00:00.000Z",
  };
}

// Two wins, a loss, a bye and a win; the next week a win, a win and a loss in the
// top 8, where GEM numbers the rounds P1, P2 and so on.
const inOrder = [
  played("2026-10-03", "1", Win),
  played("2026-10-03", "2", Win, "Robin Example"),
  played("2026-10-03", "3", Loss, "Robin Example"),
  played("2026-10-03", "4", Bye, "BYE"),
  played("2026-10-03", "5", Win),
  played("2026-10-10", "1", Win, "Robin Example"),
  played("2026-10-10", "10", Win),
  played("2026-10-10", "P1", Loss, "Robin Example"),
];

/** Every order GEM, a file or the database could hand the matches over in. */
const arrivals: [string, MatchRecord[]][] = [
  ["in order", inOrder],
  ["newest first", [...inOrder].reverse()],
  ["newest event first, rounds from one up", [...inOrder.slice(5), ...inOrder.slice(0, 5)]],
  ["by result", [...inOrder].sort((a, b) => a.result.localeCompare(b.result))],
];

for (const [name, matches] of arrivals) {
  test(`matches that arrive ${name} are put in the order they were played`, () => {
    assert.deepEqual([...matches].sort(byTimePlayed).map((m) => m.id), inOrder.map((m) => m.id));
  });

  test(`matches that arrive ${name} give the same streaks everywhere`, () => {
    const expected = { currentStreak: { type: Loss, count: 1 }, longestWinStreak: 3, longestLossStreak: 1 };
    assert.deepEqual(computeOverallStats(matches).streaks, expected);
    assert.deepEqual(computeStreaks([...matches].sort(byTimePlayed)), expected);

    const recap = computeSessionRecap([], matches, matches);
    assert.equal(recap.bestStreak, expected.longestWinStreak);
    assert.deepEqual(recap.currentStreak, expected.currentStreak);
  });

  test(`matches that arrive ${name} give the same rating and the same chart`, () => {
    assert.equal(computeEloRating(matches), computeEloRating(inOrder));
    assert.deepEqual(computeEloHistory(matches), computeEloHistory(inOrder));
    assert.deepEqual(
      computeRollingWinRate(matches, 2).map((point) => point.winRate),
      [100, 50, 50, 100, 100, 50],
    );
  });

  test(`matches that arrive ${name} list the latest one against an opponent first`, () => {
    const opponent = computeOpponentStats(matches).find((o) => o.opponentName === "Robin Example");
    assert.deepEqual(
      opponent?.matches.map((m) => m.id),
      ["2026-10-10 P1", "2026-10-10 1", "2026-10-03 3", "2026-10-03 2"],
    );
  });
}
