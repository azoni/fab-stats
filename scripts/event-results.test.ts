/**
 * How events are classified, which ones count as rated, and what a top finish at
 * one is filed under. Run with `tsx scripts/event-results.test.ts`; no Firebase
 * or browser required. Event names are ones GEM has really used.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import {
  computeEventStats,
  computeHeroStats,
  computeOpponentStats,
  computeOverallStats,
  computePlayoffFinishes,
  getAttendedEventType,
  getEventType,
  isRatedMatch,
} from "@/lib/stats";
import { evaluateAchievements } from "@/lib/achievements";
import { computeEventBadges, matchesTierFilter } from "@/lib/events";
import { computeEloRating } from "@/lib/elo";
import { getEventType as getAgentEventType } from "../netlify/functions/lib/agent/stats";

const BEFORE = "2026-08-30T12:00:00.000Z";
const AFTER = "2026-11-02T12:00:00.000Z";

let id = 0;
function match(name: string, eventType: string | undefined, fields: Partial<MatchRecord> = {}, round = "Round 1"): MatchRecord {
  return {
    id: String(++id),
    date: "2026-10-03",
    heroPlayed: "Fang",
    opponentHero: "Aurora",
    opponentName: `Opponent ${id}`,
    result: MatchResult.Win,
    format: GameFormat.ClassicConstructed,
    notes: `${name} | ${round}`,
    source: "extension",
    createdAt: AFTER,
    ...(eventType ? { eventType } : {}),
    ...fields,
  };
}

/** Lost in the final of a top 8. */
function finalist(name: string, eventType: string | undefined, fields: Partial<MatchRecord> = {}): MatchRecord[] {
  return [
    match(name, eventType, fields, "Round 1"),
    match(name, eventType, fields, "Round P1"),
    match(name, eventType, fields, "Round P2"),
    match(name, eventType, { ...fields, result: MatchResult.Loss }, "Round P3"),
  ];
}
const filedUnder = (matches: MatchRecord[]) =>
  computePlayoffFinishes(computeEventStats(matches)).map((f) => `${f.type} ${f.eventType}`);

const SIDE_EVENTS = [
  "Battle Hardened SeaTac Rebound",
  "SAT 1600 Blitz - US Nationals",
  "Calling Kansas City - Friday 10 AM - Gold Col Foil Blade Beckoner - Silver Age",
  "Calling Seattle - Promo Classic Constructed Double Prizes",
];
for (const name of SIDE_EVENTS) {
  test(`GEM's On Demand beats the major in the name: ${name}`, () => {
    assert.equal(getEventType(match(name, "On Demand")), "On Demand");
    assert.equal(getAgentEventType(match(name, "On Demand") as never), "On Demand");
  });
}

const MARKED_SIDE_EVENTS = [
  "Calling Atlanta - Friday 9 AM - SINK BELOW PROMO - Living Legend Championship",
  "FRI 1100 Commoner (Double Prizes) - World Championship Philadelphia",
  "Pro Tour Las Vegas - Sunday 4 PM - PROMO FATE FORESEEN - Sealed Deck Omens- Double Prizes",
  "Battle Hardened side event: Classic Constructed",
  "National Festival Germany 2026 - Sealed Deck Side Event",
];
for (const name of MARKED_SIDE_EVENTS) {
  test(`a side event is recognised by name when GEM's type is missing: ${name}`, () => {
    assert.equal(getEventType(match(name, undefined)), "On Demand");
    assert.equal(getAgentEventType(match(name, undefined) as never), "On Demand");
  });
}

const MAIN_EVENTS: [string, string, string][] = [
  ["100th Calling Atlanta", "The Calling", "The Calling"],
  ["Calling Seattle - Calling Classic Constructed 9 AM 12/13", "The Calling", "The Calling"],
  ["SAT 1000 The Calling - US Nationals - Las Vegas", "The Calling", "The Calling"],
  ["SAT 0900 Battle Hardened (CC) - SCG CON Portland", "Battle Hardened", "Battle Hardened"],
  ["USA National Championship 2023", "Nationals", "Nationals"],
  ["Battlegrounds Belgium", "", "Battlegrounds"],
  ["BATTLE GROUNDS MANILA 3.0 BY UNBOX", "", "Battlegrounds"],
  ["Pro Quest London", "ProQuest", "ProQuest"],
  ["Pro Tour: London 2025", "Pro Tour", "Pro Tour"],
  ["Flesh and Blood $3k Path to the Pro Tour Silver Age", "Pro Tour", "Path to Pro Tour"],
  ["LDXP Sacramento 2026 5k CC", "", "Path to Pro Tour"],
  ["LDXP Tacoma ProQuest+", "", "ProQuest"],
  // Smaller events keep the type in their name, whatever GEM filed them under.
  ["Sunday Showdown Atlanta", "On Demand", "Showdown"],
  ["Skirmish Season 14", "On Demand", "Skirmish"],
  ["Friday Armory", "On Demand", "Armory"],
];
for (const [name, stored, expected] of MAIN_EVENTS) {
  test(`${name} (${stored || "no type"}) is ${expected}`, () => {
    assert.equal(getEventType(match(name, stored || undefined)), expected);
    assert.equal(getAgentEventType(match(name, stored || undefined) as never), expected);
  });
}

const earned = (matches: MatchRecord[]) =>
  evaluateAchievements(matches, computeOverallStats(matches), computeHeroStats(matches), computeOpponentStats(matches)).map((a) => a.id);

test("someone who played only side events still attended the major", () => {
  const side = match(SIDE_EVENTS[3], "On Demand");
  assert.equal(getAttendedEventType(side), "The Calling");
  assert.ok(earned([side]).includes("calling_1"));
  assert.ok(earned([match(MARKED_SIDE_EVENTS[1], undefined)]).includes("worlds_1"));
  assert.equal(getAttendedEventType(match("Thursday Night On Demand", "On Demand")), "On Demand");
  assert.equal(getAttendedEventType(match(SIDE_EVENTS[3], "On Demand", { eventTypeOverride: "On Demand" })), "On Demand");
});

test("rated achievements can be earned again", () => {
  const season = Array.from({ length: 10 }, (_, i) => match("Pro Quest London", "ProQuest", { rated: false }, `Round ${i + 1}`));
  assert.ok(earned(season).includes("rated_10"));
  assert.ok(!earned(season.slice(1)).includes("rated_10"));
});

test("a player's own correction still wins", () => {
  const m = match("Battle Hardened SeaTac Rebound", "On Demand", { eventTypeOverride: "Armory" });
  assert.equal(getEventType(m), "Armory");
});

test("GEM's mark counts whenever it is there", () => {
  assert.equal(isRatedMatch(match("Friday Armory", "Armory", { rated: true, createdAt: BEFORE })), true);
});

test("without the mark, imports since GEM dropped it go by the kind of event, old events included", () => {
  assert.equal(isRatedMatch(match("Calling: Paris", "The Calling", { rated: false })), true);
  assert.equal(isRatedMatch(match("Road to Nationals Oslo", "Road to Nationals", { rated: false, date: "2024-02-03" })), true);
  assert.equal(isRatedMatch(match("Pro Quest London", "ProQuest")), true);
  assert.equal(isRatedMatch(match("Friday Armory", "Armory", { rated: false })), false);
  assert.equal(isRatedMatch(match("Skirmish Season 14", "Skirmish", { rated: false })), false);
  assert.equal(isRatedMatch(match(SIDE_EVENTS[2], "On Demand", { rated: false })), false);
});

test("imports from before that day keep their answer", () => {
  assert.equal(isRatedMatch(match("Team Blitz Battle Hardened", "Battle Hardened", { rated: false, createdAt: BEFORE })), false);
  assert.equal(isRatedMatch(match("Calling Seoul", "The Calling", { rated: false, createdAt: "2026-09-27T23:59:59.000Z" })), false);
});

test("a hand-entered match is never rated by its type alone", () => {
  assert.equal(isRatedMatch(match("Worlds", "Worlds", { source: "manual" })), false);
  assert.equal(isRatedMatch({ ...match("Worlds", "Worlds"), createdAt: undefined as unknown as string }), false);
});

test("a top finish at a major imported since then is filed under the major", () => {
  assert.deepEqual(filedUnder(finalist("Calling: Paris", "The Calling", { rated: false })), ["finalist The Calling"]);
  assert.deepEqual(filedUnder(finalist("Battlegrounds Belgium", undefined, { rated: false })), ["finalist Battlegrounds"]);
  assert.deepEqual(filedUnder(finalist("Calling Seoul", "The Calling", { rated: false, date: "2026-09-12" })), ["finalist The Calling"]);
});

test("a top finish at a side event is still filed under Other", () => {
  for (const name of SIDE_EVENTS) assert.deepEqual(filedUnder(finalist(name, "On Demand", { rated: false })), ["finalist Other"]);
  for (const name of MARKED_SIDE_EVENTS) assert.deepEqual(filedUnder(finalist(name, undefined)), ["finalist Other"]);
});

test("finishes imported before that day do not change", () => {
  assert.deepEqual(filedUnder(finalist("Calling Hamburg", "The Calling", { rated: true, createdAt: BEFORE })), ["finalist The Calling"]);
  assert.deepEqual(filedUnder(finalist("Team Blitz Battle Hardened", "Battle Hardened", { rated: false, createdAt: BEFORE })), ["finalist Other"]);
});

test("event badges appear for majors again, not for side events", () => {
  const badges = (matches: MatchRecord[]) => computeEventBadges(computeEventStats(matches)).map((b) => b.tier);
  assert.deepEqual(badges(finalist("Calling: Paris", "The Calling", { rated: false })), ["calling"]);
  assert.deepEqual(badges(finalist(SIDE_EVENTS[3], "On Demand", { rated: false })), []);
});

test("the tier filter agrees with the rated rule", () => {
  const calling = match("Calling: Paris", "The Calling", { rated: false });
  const armory = match("Friday Armory", "Armory", { rated: false });
  for (const [filter, expected] of [["all", [true, true]], ["rated", [true, false]], ["unrated", [false, true]], ["3", [true, false]], ["1", [false, true]]] as const) {
    assert.deepEqual([calling, armory].map((m) => matchesTierFilter(m, filter)), expected, filter);
  }
});

test("a major weighs the same in the site's rating with GEM's mark or without it", () => {
  const marked = match("Calling Hamburg", "The Calling", { rated: true, createdAt: BEFORE });
  const unmarked = match("Calling: Paris", "The Calling", { rated: false });
  const side = match(SIDE_EVENTS[0], "On Demand", { rated: false });
  assert.equal(computeEloRating([unmarked]), computeEloRating([marked]));
  assert.ok(computeEloRating([side]) < computeEloRating([unmarked]));
});
