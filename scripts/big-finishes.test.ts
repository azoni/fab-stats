/**
 * What a result counts, what the event is called and which results are the big ones.
 * Run with `tsx scripts/big-finishes.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import { finishLine, finishScore, finishSentence, isBig, shortEventName } from "@/lib/big-finishes";
import { computeBigFinishes, computeEventStats } from "@/lib/stats";

const { Win, Loss } = MatchResult;

test("how far and at what kind of event count together", () => {
  const order = [
    finishScore("champion", "Worlds"),
    finishScore("champion", "Pro Tour"),
    finishScore("champion", "The Calling"),
    finishScore("champion", "Nationals"),
    finishScore("top8", "Pro Tour"),
    finishScore("champion", "Battle Hardened"),
    finishScore("top8", "The Calling"),
    finishScore("day2", "The Calling"),
    finishScore("champion", "ProQuest"),
    finishScore("champion", "Skirmish"),
    finishScore("champion", "Something Else"),
  ];
  assert.deepEqual(
    order,
    [...order].sort((a, b) => b - a),
  );
  assert.ok(order.every((score) => score === Math.round(score * 10) / 10), "like the numbers they're compared with");
});

test("big is what counts as much as a win at a ProQuest", () => {
  const big = (...finish: Parameters<typeof finishScore>) => isBig(finishScore(...finish));
  assert.ok(big("champion", "ProQuest") && big("champion", "Road to Nationals"));
  assert.ok(big("day2", "The Calling") && big("day2", "Pro Tour") && big("day2", "Nationals"));
  assert.ok(big("top8", "Battle Hardened"));
  assert.ok(!big("finalist", "ProQuest") && !big("champion", "Skirmish") && !big("champion", "Armory"));
});

test("a large event is called after its place", () => {
  const names: [type: string, name: string, short: string][] = [
    ["The Calling", "CALLING: ROTTERDAM 2026", "Calling Rotterdam"],
    ["The Calling", "The Calling: Minneapolis - Classic Constructed", "Calling Minneapolis"],
    ["The Calling", "Calling Hong Kong (Sealed)", "Calling Hong Kong"],
    ["The Calling", "The Calling", "The Calling"],
    ["Battle Hardened", "Battle Hardened: Atlanta (Blitz)", "Battle Hardened Atlanta"],
    ["Battle Hardened", "BATTLE HARDENED: SAN JOSE 2026", "Battle Hardened San Jose"],
    ["Pro Tour", "Pro Tour: Yokohama 2026", "Pro Tour Yokohama"],
    ["Nationals", "National Championship 2026 - Chile", "Chile Nationals"],
    ["Nationals", "National Championship 2026 - United Kingdom", "UK Nationals"],
    ["Worlds", "World Championship 2026", "World Championship"],
    // These carry the name of a store, and that stays out
    ["ProQuest", "ProQuest Example City @ Riverside Games", "ProQuest"],
    ["Road to Nationals", "Road to Nationals - Riverside Games", "Road to Nationals"],
    ["Battle Hardened", "Battle Hardened hosted by Riverside Games", "Battle Hardened"],
  ];
  assert.deepEqual(
    names.map(([type, name]) => shortEventName(type, name)),
    names.map(([, , short]) => short),
  );
});

test("a result makes a line and a sentence", () => {
  const say = (result: Parameters<typeof finishLine>[0]["result"], eventType: string, event: string) => [
    finishLine({ result, eventType, event }),
    finishSentence({ result, eventType, event }),
  ];
  assert.deepEqual(say("top8", "The Calling", "Calling Rotterdam"), [
    "Top 8 at Calling Rotterdam",
    "You made Top 8 at Calling Rotterdam.",
  ]);
  assert.deepEqual(say("champion", "ProQuest", "ProQuest"), ["Won a ProQuest", "You won a ProQuest."]);
  assert.deepEqual(say("finalist", "Worlds", "World Championship"), [
    "Finalist at the World Championship",
    "You played the final of the World Championship.",
  ]);
  assert.deepEqual(say("day2", "The Calling", "The Calling"), ["Day 2 at a Calling", "You made Day 2 at a Calling."]);
});

let id = 0;
/** An event round by round: "W" a win, "L" a loss */
const event = (eventType: string, name: string, date: string, rounds: string, fields: Partial<MatchRecord> = {}) =>
  rounds.split(" ").map((round): MatchRecord => {
    const [, stage, result] = /^(\d+|P|T8)([WL])$/.exec(round)!;
    return {
      id: String(++id),
      date,
      heroPlayed: "Dorinthea Ironsong",
      opponentHero: "Aurora",
      result: result === "W" ? Win : Loss,
      format: GameFormat.ClassicConstructed,
      eventType,
      rated: true,
      notes: `${name} | ${stage === "P" ? "Playoff" : stage === "T8" ? "Top 8" : `Round ${stage}`}`,
      source: "extension",
      createdAt: "2026-11-02T12:00:00.000Z",
      ...fields,
    };
  });

test("the biggest results of a player come first", () => {
  const events = computeEventStats([
    ...event("ProQuest", "ProQuest Example Town", "2026-02-07", "1W 2W PW PW PW"),
    ...event("The Calling", "CALLING: ROTTERDAM 2026", "2026-06-06", "1W 2W 3W PL", { heroPlayed: "Fai, Rising Rebellion" }),
    ...event("The Calling", "Calling: Minneapolis", "2026-08-08", "1W 2W 3L 4W 5W 6W 7L 8W 9W 10L 11W 12W"),
    ...event("Skirmish", "Skirmish Season 12", "2026-09-05", "1W 2W 3W"),
    ...event("Armory", "Friday Armory", "2026-09-11", "1W 2W 3W"),
  ]);
  const found = computeBigFinishes(events).filter((f) => isBig(f.score));
  assert.deepEqual(
    found.map((f) => [finishLine(f), f.hero, `${f.wins}–${f.losses}`]),
    [
      ["Top 8 at Calling Rotterdam", "Fai, Rising Rebellion", "3–1"],
      ["Day 2 at Calling Minneapolis", "Dorinthea Ironsong", "9–3"],
      ["Won a ProQuest", "Dorinthea Ironsong", "5–0"],
    ],
  );
});

test("of two equal results the newer one counts", () => {
  const events = computeEventStats([
    ...event("ProQuest", "ProQuest Example Town", "2026-02-07", "1W PW"),
    ...event("ProQuest", "ProQuest Sampleville", "2026-04-11", "1W PW"),
  ]);
  assert.deepEqual(
    computeBigFinishes(events).map((f) => f.date),
    ["2026-04-11", "2026-02-07"],
  );
});
