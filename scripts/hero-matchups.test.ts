/** Run with `tsx scripts/hero-matchups.test.ts`; no Firebase or browser required. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MatchResult, type HeroMatchupDoc, type MatchRecord } from "@/types";
import { aggregateCommunityHeroMatchups, getMonthsForPreset, tallyMatchups } from "@/lib/hero-matchup-data";

const now = new Date("2026-10-26T01:00:00.000Z");

test("only the all-time preset produces the unbounded month sentinel", () => {
  assert.deepEqual(getMonthsForPreset("all", now), []);
  assert.deepEqual(getMonthsForPreset("custom:2026-10-26:2026-10-26", now), ["2026-10"]);
});

test("custom ranges include the end month even when its day is earlier", () => {
  assert.deepEqual(getMonthsForPreset("custom:2026-07-28:2026-10-26", now), [
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
  ]);
});

test("January 31 cannot skip February or a March 1 endpoint", () => {
  assert.deepEqual(getMonthsForPreset("custom:2026-01-31:2026-03-01", now), ["2026-01", "2026-02", "2026-03"]);
});

test("valid leap days and year boundaries retain every included month", () => {
  assert.deepEqual(getMonthsForPreset("custom:2023-12-31:2024-02-29", now), ["2023-12", "2024-01", "2024-02"]);
});

for (const preset of [
  "custom:2026-10-26:2026-10-25",
  "custom:2026-11-01:2026-10-31",
  "custom:2026-02-29:2026-03-01",
  "custom:2026-02-30:2026-03-01",
  "custom:2026-13-01:2027-01-01",
  "custom:2026-10-00:2026-10-31",
  "custom:2026-1-01:2026-10-31",
  "custom::2026-10-31",
  "custom:2026-10-01:",
  "custom:2026-10-01:2026-10-31:extra",
  "custom:invalid:2026-10-31",
]) {
  test(`invalid range throws instead of requesting all time: ${preset}`, () => {
    assert.throws(() => getMonthsForPreset(preset, now), RangeError);
  });
}

test("legacy rolling presets retain their calendar-month windows in UTC", () => {
  // This instant is still February in UTC, even though the input says March.
  const boundary = new Date("2026-03-01T00:30:00+14:00");
  assert.deepEqual(getMonthsForPreset("30d", boundary), ["2026-01", "2026-02"]);
  assert.deepEqual(getMonthsForPreset("90d", boundary), ["2025-12", "2026-01", "2026-02"]);
  assert.deepEqual(getMonthsForPreset("current", boundary), ["2026-02"]);
  assert.equal(boundary.toISOString(), "2026-02-28T10:30:00.000Z");
});

function tally(hero1Wins: number, hero2Wins: number, draws = 0) {
  return {
    hero1Wins,
    hero2Wins,
    draws,
    total: hero1Wins + hero2Wins + draws,
  };
}

function doc(overrides: Partial<HeroMatchupDoc> = {}): HeroMatchupDoc {
  return {
    hero1: "Bravo, Showstopper",
    hero2: "Dorinthea Ironsong",
    month: "2026-10",
    ...tally(13, 6, 1),
    byFormat: {
      "Classic Constructed": tally(4, 5, 1),
      Blitz: tally(9, 1),
    },
    byEventType: { Armory: tally(10, 4, 1), ProQuest: tally(3, 2) },
    byFormatEventType: {
      "Classic Constructed": {
        Armory: tally(1, 3, 1),
        ProQuest: tally(3, 2),
      },
      Blitz: { Armory: tally(9, 1) },
    },
    byRated: { rated: tally(3, 2), unrated: tally(10, 4, 1) },
    updatedAt: "2026-10-26T00:00:00.000Z",
    ...overrides,
  };
}

function expected(record: HeroMatchupDoc, counts: ReturnType<typeof tally>) {
  return { hero1: record.hero1, hero2: record.hero2, ...counts };
}

test("format and event intersection includes only matching-format events", () => {
  const record = doc();
  assert.deepEqual(aggregateCommunityHeroMatchups([record], "Classic Constructed", undefined, "Armory"), [
    expected(record, tally(1, 3, 1)),
  ]);
});

test("missing format/event intersection never falls back to broader event totals", () => {
  const intersections: HeroMatchupDoc["byFormatEventType"][] = [
    undefined,
    {},
    { Blitz: { Armory: tally(9, 1) } },
    { "Classic Constructed": { ProQuest: tally(3, 2) } },
  ];
  for (const byFormatEventType of intersections) {
    assert.deepEqual(
      aggregateCommunityHeroMatchups([doc({ byFormatEventType })], "Classic Constructed", undefined, "Armory"),
      [],
    );
  }
});

test("available intersections aggregate across months without admitting legacy broad totals", () => {
  const october = doc();
  const september = doc({ month: "2026-09" });
  const legacy = doc({ month: "2026-08", byFormatEventType: undefined });
  const records = [october, september, legacy];
  const before = JSON.stringify(records);
  assert.deepEqual(aggregateCommunityHeroMatchups(records, "Classic Constructed", undefined, "Armory"), [
    expected(october, tally(2, 6, 2)),
  ]);
  assert.equal(JSON.stringify(records), before);
});

test("single dimensions and unfiltered totals retain their original meanings", () => {
  const record = doc();
  assert.deepEqual(aggregateCommunityHeroMatchups([record]), [expected(record, tally(13, 6, 1))]);
  assert.deepEqual(aggregateCommunityHeroMatchups([record], "Blitz"), [expected(record, tally(9, 1))]);
  assert.deepEqual(aggregateCommunityHeroMatchups([record], undefined, "rated"), [expected(record, tally(3, 2))]);
  assert.deepEqual(aggregateCommunityHeroMatchups([record], undefined, "unrated"), [expected(record, tally(10, 4, 1))]);
  assert.deepEqual(aggregateCommunityHeroMatchups([record], undefined, undefined, "Armory"), [
    expected(record, tally(10, 4, 1)),
  ]);
});

test("format case and event aliases still resolve within the exact intersection", () => {
  const record = doc({
    byFormatEventType: { "classic constructed": { PQ: tally(2, 3) } },
  });
  assert.deepEqual(aggregateCommunityHeroMatchups([record], "Classic Constructed", undefined, "ProQuest"), [
    expected(record, tally(2, 3)),
  ]);
});

test("distinct pairs retain orientation, draws and exact totals across months", () => {
  const first = doc({ hero1: "A_B", hero2: "C" });
  const second = doc({ hero1: "A", hero2: "B_C", ...tally(2, 7, 3) });
  assert.deepEqual(aggregateCommunityHeroMatchups([first, { ...first, month: "2026-09", ...tally(1, 2, 3) }, second]), [
    expected(first, tally(14, 8, 4)),
    expected(second, tally(2, 7, 3)),
  ]);
});

test("missing and zero-count dimensions return no invented cells", () => {
  assert.deepEqual(aggregateCommunityHeroMatchups([], "Blitz"), []);
  assert.deepEqual(aggregateCommunityHeroMatchups([doc({ byRated: undefined })], undefined, "rated"), []);
  assert.deepEqual(aggregateCommunityHeroMatchups([doc({ ...tally(0, 0, 0), byFormat: undefined })]), []);
  assert.deepEqual(aggregateCommunityHeroMatchups([doc()], "Draft"), []);
});

// ── What imports, edits and deletions change in the counters ──

const IRA = "Ira, Scarlet Revenger";
const KATSU = "Katsu, the Wanderer";
const PRISM = "Prism, Awakener of Sol";

function game(result: MatchResult, extra: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: "m",
    date: "2026-11-07",
    heroPlayed: IRA,
    opponentHero: KATSU,
    result,
    format: "Blitz",
    eventType: "Armory",
    rated: false,
    createdAt: "2026-11-07T10:00:00.000Z",
    ...extra,
  } as MatchRecord;
}

test("a match counts for the pair, its format, event type and rating", () => {
  const [change, ...rest] = tallyMatchups("me", [game(MatchResult.Win), game(MatchResult.Loss), game(MatchResult.Draw)]);
  const each = { hero1Wins: 1, hero2Wins: 1, draws: 1, total: 3 };
  assert.deepEqual(rest, []);
  assert.deepEqual(change, {
    hero1: IRA,
    hero2: KATSU,
    month: "2026-11",
    counts: {
      ...each,
      byFormat: { Blitz: each },
      byRated: { unrated: each },
      byEventType: { Armory: each },
      byFormatEventType: { Blitz: { Armory: each } },
    },
  });
});

test("wins go to the right side, whoever plays the hero", () => {
  const seen = (m: MatchRecord) => tallyMatchups("me", [m])[0].counts;
  assert.equal(seen(game(MatchResult.Win)).hero1Wins, 1);
  assert.equal(seen(game(MatchResult.Win, { heroPlayed: KATSU, opponentHero: IRA })).hero2Wins, 1);
  assert.equal(seen(game(MatchResult.Loss, { heroPlayed: KATSU, opponentHero: IRA })).hero1Wins, 1);
});

test("byes, unknown heroes and names outside the card list don't count", () => {
  const skipped = [
    game(MatchResult.Bye),
    game(MatchResult.Win, { heroPlayed: "Unknown" }),
    game(MatchResult.Win, { opponentHero: "Unknown" }),
    game(MatchResult.Win, { opponentHero: undefined }),
    game(MatchResult.Win, { opponentHero: "Nobody Special" }),
  ];
  assert.deepEqual(tallyMatchups("me", skipped), []);
  assert.deepEqual(tallyMatchups("me", [], skipped), []);
});

test("deleting takes out exactly what importing put in", () => {
  const matches = [
    game(MatchResult.Win),
    game(MatchResult.Loss, { heroPlayed: "Unknown" }),
    game(MatchResult.Draw, { opponentHero: PRISM, format: "Classic Constructed" as MatchRecord["format"] }),
  ];
  assert.deepEqual(tallyMatchups("me", matches, matches), []);
  const negated = JSON.stringify(tallyMatchups("me", matches)).replace(/:(\d+)/g, (_, n) => `:${n === "0" ? 0 : -n}`);
  assert.equal(JSON.stringify(tallyMatchups("me", [], matches)), negated);
  // Never minus zero: the database would store it as a decimal
  assert.ok(!Object.is(tallyMatchups("me", [], matches)[0].counts.draws, -0));
});

test("an edit moves only what changed", () => {
  const before = game(MatchResult.Win);
  assert.deepEqual(tallyMatchups("me", [{ ...before, matchNotes: "close one" }], [before]), []);

  const hero = tallyMatchups("me", [{ ...before, heroPlayed: PRISM }], [before]);
  assert.deepEqual(hero.map((c) => [c.hero1, c.hero2, c.counts.total]), [[KATSU, PRISM, 1], [IRA, KATSU, -1]]);

  const [format] = tallyMatchups("me", [{ ...before, format: "Silver Age" as MatchRecord["format"] }], [before]);
  assert.equal(format.counts.total, 0);
  assert.deepEqual(
    Object.entries(format.counts.byFormat).map(([name, n]) => [name, (n as { total: number }).total]),
    [["Silver Age", 1], ["Blitz", -1]],
  );

  // A hero filled in later was never counted before
  const filled = tallyMatchups("me", [before], [{ ...before, opponentHero: "Unknown" }]);
  assert.deepEqual(filled.map((c) => c.counts.total), [1]);
});
