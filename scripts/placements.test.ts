/**
 * How far a player got in the cut, and what day two was. Every page asks the same
 * functions; the event card used to call each cut "Top 8" while the trophy case said
 * "Champion". Run with `tsx scripts/placements.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import { cutFinish, cutStages } from "@/lib/placements";
import {
  computeBestFinish,
  computeEventStats,
  computeMinorEventFinishes,
  computePlayoffFinishes,
  computeTournamentAnalytics,
  eventFinish,
  eventsWithoutHero,
} from "@/lib/stats";
import { computeEventBadges } from "@/lib/events";

const RESULT = { W: MatchResult.Win, L: MatchResult.Loss, D: MatchResult.Draw, B: MatchResult.Bye };

let id = 0;
/** "1W 2L P1W Playoff:L Finals:L" → one match each */
function played(rounds: string, fields: Partial<MatchRecord> = {}, event = "Example Event"): MatchRecord[] {
  return rounds.split(" ").map((text) => {
    const [, round, result] = /^(.*?):?([WLDB])$/.exec(text)!;
    const label = /^(\d+|P\d+)$/.test(round) ? `Round ${round}` : round.replaceAll("_", " ");
    return {
      id: String(++id),
      date: "2026-10-03",
      heroPlayed: "Fang",
      opponentHero: "Aurora",
      opponentName: `Opponent ${id}`,
      result: RESULT[result as keyof typeof RESULT],
      format: GameFormat.ClassicConstructed,
      eventType: "ProQuest",
      rated: true,
      notes: `${event} | ${label}`,
      source: "extension" as const,
      createdAt: "2026-11-02T12:00:00.000Z",
      ...fields,
    };
  });
}
const stages = (rounds: string) =>
  cutStages(played(rounds)).map(({ match, stage }) => `${stage} ${match.result}`);

const FINISHES: [rounds: string, finish: ReturnType<typeof cutFinish>, why: string][] = [
  ["1W 2W 3L", null, "no cut"],
  ["1W P1L", "top8", "out in the first round"],
  ["1W P1W P2L", "top4", "out in the second"],
  ["1W P1W P2W P3L", "finalist", "out in the third"],
  ["1W P1W P2W P3W", "champion", "won all three"],
  ["4W P1W P2W", "champion", "a cut to four has two rounds"],
  ["3W P1W", "champion", "a final between the first two"],
  ["1W P2L", "top4", "the number says how far, also when a round is missing"],
  // GEM's own label carries no number and no order
  ["5L Playoff:L", "top8", ""],
  ["5L Playoff:L Playoff:W", "top4", "the loss came last, wherever it's listed"],
  ["5L Playoff:W Playoff:L Playoff:W", "finalist", ""],
  ["5L Playoff:W Playoff:W Playoff:W", "champion", ""],
  ["5L Playoff:B Playoff:W Playoff:L", "finalist", "a bye counts as a round survived"],
  ["5L Playoff:W Playoff:W Playoff:D", "finalist", "a final that was split isn't a win"],
  ["5L Playoff:D", "top8", ""],
  // Files and older imports name the rounds
  ["Top_8:W Top_4:L", "top4", ""],
  ["Quarterfinals:W Semifinals:W Finals:L", "finalist", ""],
  ["Finals:W", "champion", ""],
  ["Finals:L", "finalist", ""],
  ["Round_Top_8:L", "top8", ""],
  ["Top_16:L", null, "not a finish we list"],
  // Two events of the same name on one day end up as one
  ["1W 1W Playoff:W Playoff:W Playoff:W Playoff:L", "champion", "won one, lost the other"],
  ["1W 1W Playoff:L Playoff:L", "top8", ""],
  ["1W 1W Playoff:W Playoff:L Playoff:W Playoff:L", "top4", "never more than the record shows"],
  ["1W 1W P1L P1W P2W P3W", "champion", ""],
];
for (const [rounds, finish, why] of FINISHES) {
  test(`${rounds} is ${finish ?? "no finish"}${why && `: ${why}`}`, () => {
    assert.equal(cutFinish(played(rounds)), finish);
    assert.equal(cutFinish(played(rounds).reverse()), finish, "in any order");
  });
}

test("the bracket counts back from the finish", () => {
  assert.deepEqual(stages("5W P1W P2W P3L"), ["Top 8 win", "Top 4 win", "Finals loss"]);
  assert.deepEqual(stages("5W P2W P1W P3W"), ["Top 8 win", "Top 4 win", "Finals win"]);
  assert.deepEqual(stages("4W P1W P2W"), ["Top 4 win", "Finals win"], "a cut to four");
  assert.deepEqual(stages("4W P1L"), ["Top 8 loss"]);
  assert.deepEqual(stages("5W Playoff:L Playoff:W"), ["Top 8 win", "Top 4 loss"]);
  assert.deepEqual(stages("5W Playoff:W"), ["Finals win"]);
  assert.deepEqual(stages("5W Playoff:W Playoff:W"), ["Playoff win", "Playoff win"], "nothing says which came first");
  assert.deepEqual(stages("5W Playoff:L Playoff:W Playoff:W"), ["Playoff win", "Playoff win", "Finals loss"]);
  assert.deepEqual(stages("5W Finals:L Top_8:W Top_4:W"), ["Top 8 win", "Top 4 win", "Finals loss"]);
  assert.deepEqual(stages("5W 6L"), []);
});

test("every page names the same finish", () => {
  const events = computeEventStats([
    ...played("1W 2W P1W P2W P3W"),
    ...played("1W 2W 3W", { eventType: "Skirmish", date: "2026-10-04" }, "Small Skirmish"),
    ...played("1W 2W 3L", { eventType: "Skirmish", date: "2026-10-05" }, "Lost Skirmish"),
    ...played("1W 2W 3W", { eventType: "Armory", date: "2026-10-06" }, "Clean Armory"),
    ...played("1W 2W 3W Playoff:W Playoff:L", { eventType: "The Calling", date: "2026-10-07" }, "Calling: Example"),
  ]);
  assert.deepEqual(
    events.map((e) => [e.eventName, eventFinish(e)]),
    [["Calling: Example", "top4"], ["Clean Armory", null], ["Lost Skirmish", null], ["Small Skirmish", "champion"], ["Example Event", "champion"]],
  );
  assert.deepEqual(
    computePlayoffFinishes(events).map((f) => [f.eventName, f.type, f.eventType]),
    [["Calling: Example", "top4", "The Calling"], ["Small Skirmish", "champion", "Skirmish"], ["Example Event", "champion", "ProQuest"]],
  );
  assert.deepEqual(
    computeMinorEventFinishes(events).map((f) => [f.eventName, f.type]),
    [["Clean Armory", "undefeated"], ["Small Skirmish", "champion"], ["Example Event", "champion"]],
  );
  assert.deepEqual(computeEventBadges(events).map((b) => b.bestFinish), ["Top 4"]);
  const best = (list: typeof events) => [computeBestFinish(list)?.label, computeBestFinish(list)?.eventName];
  assert.deepEqual(best(events), ["Top 4", "Calling: Example"], "more than winning something smaller");
  assert.deepEqual(best(events.slice(1)), ["Champion", "Example Event"], "the bigger event of the two it won");
});

const LONG = "1W 2W 3L 4W 5W 6W 7L 8W 9W 10L 11W 12W P1W P2L";
const calling = (rounds = LONG, fields: Partial<MatchRecord> = {}) =>
  computeEventStats(played(rounds, { eventType: "The Calling", ...fields }, "Calling: Example"));
const day2Rounds = ([event]: ReturnType<typeof calling>) =>
  event.matches.filter((m) => m.day2).map((m) => m.notes!.split("Round ")[1]).join(" ");

test("day two is worked out for events that were imported before imports marked it", () => {
  assert.equal(day2Rounds(calling()), "9 10 11 12 P1 P2");
  assert.equal(day2Rounds(calling("1W 2W 3L 4W 5W 6W 7L 8W P1L")), "", "a one-day event with a cut");
});

test("what a player set for day two stays", () => {
  const own = played(LONG, { eventType: "The Calling" }, "Calling: Example");
  const marked = own.map((m, i) => (i >= 7 ? { ...m, day2: true } : m));
  assert.equal(day2Rounds(computeEventStats(marked)), "8 9 10 11 12 P1 P2");
  assert.equal(day2Rounds(calling(LONG, { day2: false })), "", "no day two at all");
});

test("rounds that come in after the player set day two follow it", () => {
  const own = played(LONG, { eventType: "The Calling" }, "Calling: Example");
  const set = (isSecond: (i: number) => boolean) => own.map((m, i) => (i < 10 ? { ...m, day2: isSecond(i) } : m));
  assert.equal(day2Rounds(computeEventStats(set((i) => i >= 7))), "8 9 10 11 12 P1 P2");
  assert.equal(day2Rounds(computeEventStats(set(() => false))), "", "no day two at all");
});

test("tournament stats split both days and count the cut as one row", () => {
  const events = [...calling(), ...calling("1W 2L 3L", { date: "2026-10-10" }), ...computeEventStats(played("1W 2W P1L", { date: "2026-10-11" }))];
  const { day2, roundBreakdown } = computeTournamentAnalytics(events);
  assert.deepEqual(day2, {
    events: 1,
    top8s: 1,
    first: { wins: 6, losses: 2, draws: 0, winRate: 75 },
    second: { wins: 4, losses: 2, draws: 0, winRate: (4 / 6) * 100 },
    majors: { played: 2, reached: 1 },
  });
  assert.deepEqual(
    roundBreakdown.filter((r) => ["R1", "R2", "R12", "Playoffs"].includes(r.round)).map((r) => [r.round, r.wins, r.losses]),
    [["R1", 3, 0], ["R2", 2, 1], ["R12", 1, 0], ["Playoffs", 1, 2]],
  );
  assert.equal(computeTournamentAnalytics(computeEventStats(played("1W 2W"))).day2, null);
});

test("events that miss a hero are listed by format, newest first", () => {
  const unknown = { heroPlayed: "Unknown" };
  const armory = played("1W 2L 3B", { ...unknown, date: "2026-10-01" }, "Armory");
  const [known, forgotten] = played("1W 2D", { date: "2026-10-02" }, "Skirmish");
  forgotten.heroPlayed = "";
  const sealed = played("1W 2W", { ...unknown, format: GameFormat.Sealed }, "Pre-Release Weekend");
  const draft = played("3L 4W", { ...unknown, format: GameFormat.Draft }, "Pre-Release Weekend");
  const complete = played("1W", {}, "Complete");
  const onlyByes = played("1W 2B", {}, "Lucky Night");
  onlyByes[1].heroPlayed = "Unknown";

  const list = eventsWithoutHero([...armory, known, forgotten, ...sealed, ...draft, ...complete, ...onlyByes]);
  assert.deepEqual(
    list.map((e) => [e.eventName, e.format, `${e.wins}-${e.losses}-${e.draws}`, e.ids]),
    [
      ["Pre-Release Weekend", GameFormat.Sealed, "2-0-0", sealed.map((m) => m.id)],
      ["Pre-Release Weekend", GameFormat.Draft, "1-1-0", draft.map((m) => m.id)],
      ["Skirmish", GameFormat.ClassicConstructed, "0-0-1", [forgotten.id]],
      ["Armory", GameFormat.ClassicConstructed, "1-1-0", armory.map((m) => m.id)], // its bye gets the hero as well
    ],
  );
  assert.deepEqual(eventsWithoutHero(complete), []);
});

test("two events that only GEM's number tells apart ask for a hero each", () => {
  const onDemand = (rounds: string, gemEventId?: string) => played(rounds, { heroPlayed: "Unknown", gemEventId }, "On Demand");
  const records = (matches: MatchRecord[]) => eventsWithoutHero(matches).map((e) => `${e.wins}-${e.losses}`);
  assert.deepEqual(records([...onDemand("1W 2W", "1"), ...onDemand("1L", "2")]), ["2-0", "0-1"]);
  assert.deepEqual(records([...onDemand("1W 2W", "1"), ...onDemand("3L")]), ["2-1"], "one event, partly from a CSV file");
});
