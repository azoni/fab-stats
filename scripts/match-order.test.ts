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
  inOrderPlayed,
  computeEventStats,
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
    assert.deepEqual(inOrderPlayed(matches).map((m) => m.id), inOrder.map((m) => m.id));
  });

  test(`matches that arrive ${name} give the same streaks everywhere`, () => {
    const expected = { currentStreak: { type: Loss, count: 1 }, longestWinStreak: 3, longestLossStreak: 1 };
    assert.deepEqual(computeOverallStats(matches).streaks, expected);
    assert.deepEqual(computeStreaks(inOrderPlayed(matches)), expected);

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

const ids = (matches: MatchRecord[]) => matches.map((m) => m.id);

test("two events on one day aren't shuffled into each other", () => {
  const at = (event: string, rounds: string, savedAt = "2026-11-02T12:00:00.000Z") =>
    rounds.split(" ").map((text) => ({
      ...played("2026-10-03", text.slice(0, -1), text.endsWith("W") ? Win : Loss),
      id: `${event} ${text}`,
      notes: `${event} | Round ${text.slice(0, -1)}`,
      createdAt: savedAt,
    }));
  const main = at("Skirmish Example", "1W 2W 3W 4W");
  const side = at("Armory Example", "1L 2L 3L");
  const together = inOrderPlayed([...side, ...main].sort((a, b) => a.notes.slice(-1).localeCompare(b.notes.slice(-1))));
  assert.equal(computeStreaks(together).longestWinStreak, 4);
  assert.equal(computeStreaks(together).longestLossStreak, 3);
  assert.deepEqual(inOrderPlayed([...together].reverse()), together, "the same order however they arrive");

  // The event that was synced right after it came before the one synced in the evening
  const evening = at("Armory Example", "1L 2L 3L", "2026-11-02T22:00:00.000Z");
  assert.deepEqual(ids(inOrderPlayed([...evening, ...main])), ids([...main, ...evening]));
});

test("a cut without round numbers ends with the match that was lost", () => {
  const cut = (id: string, result: MatchResult) => ({ ...played("2026-10-03", "5", result), id, notes: "Armory | Playoff" });
  const matches = [cut("c", Loss), cut("a", Win), cut("b", Win), played("2026-10-03", "4", Win)];
  assert.deepEqual(ids(inOrderPlayed(matches)), ["2026-10-03 4", "a", "b", "c"]);
  assert.deepEqual(computeOverallStats(matches).streaks.currentStreak, { type: Loss, count: 1 });
  assert.equal(computeEventStats(matches)[0].matches.at(-1)?.id, "c");
});

test("an event keeps its whole name and its rounds, with a | in the name too", () => {
  const at = (event: string, round: string, result = Win) => ({ ...played("2026-10-04", round, result), notes: `${event} | Round ${round}` });
  const events = computeEventStats([
    at("SUN | 2:00PM | Blitz", "2", Loss),
    at("SUN | 2:00PM | Blitz", "1"),
    at("SUN | 5:00PM | Sealed", "1"),
    at("Round 9 Games | Weekly", "2"),
    at("Round 9 Games | Weekly", "1", Loss),
  ]);
  assert.deepEqual(
    events.map((e) => [e.eventName, e.matches.map((m) => m.notes!.slice(-1)).join()]),
    [["SUN | 2:00PM | Blitz", "1,2"], ["SUN | 5:00PM | Sealed", "1"], ["Round 9 Games | Weekly", "1,2"]],
  );
});

test("the recap after an import leaves byes out and knows an opponent under a new name", () => {
  const before = [{ ...played("2026-10-03", "1", Win, "Old Example"), opponentGemId: "10000009" }];
  const session = [
    { ...played("2026-10-10", "1", Win, "New Example"), opponentGemId: "10000009" },
    played("2026-10-10", "2", Loss, "Robin Example"),
    played("2026-10-10", "3", Bye, "BYE"),
    played("2026-10-10", "4", MatchResult.Draw, "Robin Example"),
  ];
  const { newOpponents, heroInsights } = computeSessionRecap(before, [...before, ...session], session);
  assert.deepEqual(newOpponents.map((o) => o.name), ["Robin Example"]);
  const { sessionMatches, sessionWins, sessionLosses, sessionDraws } = heroInsights[0];
  assert.deepEqual([sessionMatches, sessionWins, sessionLosses, sessionDraws], [3, 1, 1, 1]);
});
