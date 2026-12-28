/**
 * The public view of a match history: what leaves the server when somebody
 * opens another player's profile. All names here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NamedPlayers,
  PUBLIC_MATCH_FIELDS,
  fromPublicRows,
  toPublicMatches,
  toPublicRows,
} from "../src/lib/public-matches";
import {
  computeEventStats,
  computeHeroStats,
  computeOpponentStats,
  computeOverallStats,
  computePlayoffFinishes,
} from "../src/lib/stats";
import { evaluateAchievements } from "../src/lib/achievements";
import { countOpponents } from "../src/lib/opponent-groups";
import { commonOpponents, headToHead } from "../src/lib/versus";
import { MatchResult, type MatchRecord } from "../src/types";

const HEROES = ["Ira, Scarlet Revenger", "Dorinthea Ironsong", "Katsu, the Wanderer", "Unknown"];
const PEOPLE: { name: string; gemId?: string }[] = [
  { name: "Example, Sam", gemId: "10000001" },
  { name: "Alex Sample", gemId: "10000002" },
  { name: "Robin Placeholder", gemId: "10000003" },
  { name: "Kim Testcase" },
  { name: "Jo Demo" },
];

/** Three months of events, with byes, unknown opponents, notes and playoffs. */
function history(): MatchRecord[] {
  const out: MatchRecord[] = [];
  let id = 0;
  for (let e = 0; e < 30; e++) {
    const date = `2026-0${1 + (e % 3)}-${String(1 + e % 28).padStart(2, "0")}`;
    // Some stores use the separator inside their event names
    const event = e % 5 === 0 ? `ProQuest City ${e}` : e % 9 === 0 ? `SUN | 2:00PM | Blitz ${e}` : `Armory Night ${e}`;
    for (let r = 1; r <= 5; r++) {
      const who = PEOPLE[(e * 3 + r) % PEOPLE.length];
      const bye = e % 7 === 0 && r === 1;
      const unknown = e % 11 === 0 && r === 2;
      const round = e % 5 === 0 && r > 3 ? `Round P${r - 3}` : `Round ${r}`;
      out.push({
        id: `m${id++}`,
        date,
        heroPlayed: HEROES[e % 3],
        opponentHero: HEROES[(e + r) % 4],
        opponentName: bye ? "BYE" : unknown ? undefined : who.name,
        opponentGemId: bye || unknown ? undefined : who.gemId,
        result: bye ? MatchResult.Bye : [MatchResult.Win, MatchResult.Loss, MatchResult.Win, MatchResult.Draw][(e + r) % 4],
        format: "Classic Constructed" as MatchRecord["format"],
        notes: `${event} | ${round}${r === 1 ? " | Rating: +12" : ""}`,
        venue: `Store ${e % 4}`,
        eventType: e % 5 === 0 ? "ProQuest" : "Armory",
        rated: e % 5 === 0,
        matchNotes: `Private note about ${who.name}`,
        heroSuggestionSent: "Ira, Scarlet Revenger",
        extensionVersion: "2.5.0",
        gemEventId: `ev${e}`,
        goingFirst: r % 2 === 0,
        source: "extension",
        createdAt: `${date}T1${r}:00:00.000Z`,
      });
    }
  }
  return out;
}

const throughTheWire = (matches: MatchRecord[], named?: NamedPlayers) => {
  const view = toPublicMatches(matches, named);
  return fromPublicRows(PUBLIC_MATCH_FIELDS, JSON.parse(JSON.stringify(toPublicRows(view.matches))));
};

test("no name, GEM ID or private note leaves the server", () => {
  const text = JSON.stringify(throughTheWire(history()));
  for (const secret of ["Sam", "Example", "Alex", "Robin", "Placeholder", "Kim", "Testcase", "Jo Demo", "1000000", "Private note", "Rating", "2.5.0"]) {
    assert.ok(!text.includes(secret), `found "${secret}"`);
  }
  for (const m of throughTheWire(history())) {
    for (const key of Object.keys(m)) assert.ok((PUBLIC_MATCH_FIELDS as readonly string[]).includes(key), key);
  }
});

test("the statistics are the same as from the full records", () => {
  const full = history();
  const open = throughTheWire(full);
  const nameless = (matches: MatchRecord[]) =>
    computeOpponentStats(matches).map(({ opponentName, matches: list, ...rest }) => ({
      ...rest,
      known: opponentName !== "Unknown",
      ids: list.map((m) => m.id),
    }));
  assert.deepEqual(nameless(open), nameless(full));
  assert.deepEqual(computeOverallStats(open), computeOverallStats(full));
  assert.deepEqual(computeHeroStats(open), computeHeroStats(full));
  const events = (matches: MatchRecord[]) => computeEventStats(matches).map(({ matches: list, ...rest }) => ({ ...rest, ids: list.map((m) => m.id) }));
  assert.deepEqual(events(open), events(full));
  assert.deepEqual(
    computePlayoffFinishes(computeEventStats(open)),
    computePlayoffFinishes(computeEventStats(full))
  );
  const earned = (matches: MatchRecord[]) =>
    evaluateAchievements(matches, computeOverallStats(matches), computeHeroStats(matches), computeOpponentStats(matches)).map((a) => a.id);
  assert.deepEqual(earned(open), earned(full));
});

test("a player who shows their name appears under it, found by GEM ID", () => {
  const named = new NamedPlayers([{ name: "SamTheExample", gemId: "10000001" }]);
  const view = toPublicMatches(history(), named);
  assert.deepEqual(view.named, ["SamTheExample"]);
  const full = history();
  view.matches.forEach((m, i) => {
    assert.equal(m.opponentName === "SamTheExample", full[i].opponentGemId === "10000001");
  });
});

test("the same name with another GEM ID stays hidden", () => {
  const someoneElse = new NamedPlayers([{ name: "Alex Sample", gemId: "99999999" }]);
  assert.deepEqual(toPublicMatches(history(), someoneElse).named, []);
  const noGemId = new NamedPlayers([{ name: "Kim Testcase" }]);
  assert.deepEqual(toPublicMatches(history(), noGemId).named, ["Kim Testcase"]);
});

test("two opponents never share one shown name", () => {
  const matches = history();
  const named = new NamedPlayers([
    { name: "Same Name", gemId: "10000001" },
    { name: "Same Name", gemId: "10000002" },
  ]);
  const open = toPublicMatches(matches, named).matches;
  assert.equal(computeOpponentStats(open).length, computeOpponentStats(matches).length);
});

const M = (result: string, opponentName?: string, opponentGemId?: string, date = "2026-03-01") =>
  ({ date, result, opponentName, opponentGemId }) as unknown as MatchRecord;

test("versus: the record comes from whoever logged more, by GEM ID before name", () => {
  const me = { gemId: "1", displayName: "Me" };
  const them = { gemId: "2", displayName: "Them" };
  const mine = [M("win", "Them", "2"), M("loss", "Them", "3")];
  const theirs = [M("loss", "Me", "1"), M("win", "Me", "1"), M("draw", "Me", "1")];
  assert.deepEqual(headToHead(mine, theirs, me, them), { p1Wins: 1, p2Wins: 1, draws: 1, total: 3 });
  assert.deepEqual(headToHead(mine, [], me, them), { p1Wins: 1, p2Wins: 0, draws: 0, total: 1 });
  assert.equal(headToHead([], [], me, them), null);
});

test("versus: names in either order count when there is no GEM ID", () => {
  const them = { firstName: "Robin", lastName: "Placeholder", username: "robin" };
  assert.deepEqual(headToHead([M("win", "Placeholder, Robin")], [], {}, them), { p1Wins: 1, p2Wins: 0, draws: 0, total: 1 });
});

test("versus: shared opponents carry the name from my own history", () => {
  const mine = [M("win", "Sam Example", "7"), M("loss", "Kim Testcase"), M("win"), M("win", "Alex Sample", "8")];
  const theirs = [M("loss", "Sammy", "7"), M("win", "Kim Testcase"), M("loss"), M("win", "Alex Sample", "9"), M("win", "Only Theirs", "10")];
  const common = commonOpponents(mine, theirs);
  assert.deepEqual(common.map((c) => c.name).sort(), ["Kim Testcase", "Sam Example"]);
  const sam = common.find((c) => c.name === "Sam Example")!;
  assert.deepEqual([sam.p1Wins, sam.p2Losses, sam.edge], [1, 1, "p1"]);
  assert.ok(!JSON.stringify(common).includes("Only Theirs"));
});

test("an opponent under a new name is the same person, and unnamed ones can't be counted", () => {
  const matches = [
    M("win", "Sam Example", "7"), M("loss", "Sammy", "7"), M("win", "Example, Sam"), // one person
    M("win", "Kim Testcase"), M("win", "kim testcase "), // one more
    M("loss"), M("win", "Unknown"), M("bye", "BYE"),
  ];
  assert.equal(countOpponents(matches), 2);
  assert.equal(countOpponents([]), 0);
});
