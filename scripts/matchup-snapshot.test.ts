/** Run with `tsx scripts/matchup-snapshot.test.ts`; no Firebase or browser required. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { HeroMatchupDoc } from "@/types";
import { aggregateCommunityHeroMatchups } from "@/lib/hero-matchup-data";
import { fromMatchupRow, toMatchupRows, trustedMatchup, type MatchupRow } from "@/lib/matchup-snapshot-format";
import { packShards } from "../netlify/functions/lib/pack-shards";

const tally = (hero1Wins: number, hero2Wins: number, draws = 0) => ({
  hero1Wins,
  hero2Wins,
  draws,
  total: hero1Wins + hero2Wins + draws,
});

function matchup(month: string, wins: number, losses: number, extra: Partial<HeroMatchupDoc> = {}): HeroMatchupDoc {
  return {
    hero1: "Aurora",
    hero2: "Fang",
    month,
    updatedAt: "2026-11-30T00:00:00.000Z",
    ...tally(wins, losses),
    byFormat: { "Classic Constructed": tally(wins, losses) },
    byEventType: { Armory: tally(wins, losses) },
    byFormatEventType: { "Classic Constructed": { Armory: tally(wins, losses) } },
    ...extra,
  };
}

/** What a page has after the rows went through Firestore. */
const published = (docs: HeroMatchupDoc[], key: string) =>
  packShards(toMatchupRows(docs))
    .flatMap((shard) => JSON.parse(shard) as MatchupRow[])
    .map((row) => fromMatchupRow(row, key));

test("a month comes back as it was, apart from its timestamp", () => {
  const doc = matchup("2026-11", 7, 5, { byRated: { rated: tally(3, 2), unrated: tally(4, 3) } });
  assert.deepEqual(published([doc], "2026-11"), [{ ...doc, updatedAt: "" }]);
});

test("all time adds the months up, down to format and event type", () => {
  const docs = [
    matchup("2026-10", 7, 5),
    matchup("2026-11", 1, 2, {
      byFormat: { Blitz: tally(1, 2) },
      byEventType: { Skirmish: tally(1, 2) },
      byFormatEventType: { Blitz: { Skirmish: tally(1, 2) } },
    }),
    matchup("2026-11", 4, 4, { hero2: "Levia" }),
  ];
  const before = structuredClone(docs);
  const all = published(docs, "all");

  assert.deepEqual(all.map((d) => [d.hero1, d.hero2, d.total]), [["Aurora", "Fang", 15], ["Aurora", "Levia", 8]]);
  assert.deepEqual(all[0].byFormat, { "Classic Constructed": tally(7, 5), Blitz: tally(1, 2) });
  assert.deepEqual(all[0].byFormatEventType, {
    "Classic Constructed": { Armory: tally(7, 5) },
    Blitz: { Skirmish: tally(1, 2) },
  });
  assert.deepEqual(docs, before, "the months themselves must not change");
});

test("the matchup table is the same from the totals as from the months", () => {
  const docs = [
    matchup("2026-09", 2, 9, { byRated: { rated: tally(2, 1), unrated: tally(0, 8) } }),
    matchup("2026-10", 7, 5),
    matchup("2026-11", 4, 4, { hero2: "Levia" }),
  ];
  const cells: [string, string | undefined, "rated" | undefined, string | undefined, number][] = [
    ["everything", undefined, undefined, undefined, 2],
    ["format", "Classic Constructed", undefined, undefined, 2],
    ["rated", undefined, "rated", undefined, 1],
    ["event type", undefined, undefined, "Armory", 2],
    ["format and event type", "Classic Constructed", undefined, "Armory", 2],
    ["nothing played", "Blitz", undefined, undefined, 0],
  ];
  for (const [label, format, rated, eventType, pairs] of cells) {
    const fromTotals = aggregateCommunityHeroMatchups(published(docs, "all"), format, rated, eventType);
    assert.deepEqual(fromTotals, aggregateCommunityHeroMatchups(docs, format, rated, eventType), label);
    assert.equal(fromTotals.length, pairs, label);
  }
});

test("a part that claims more than the whole doesn't count, a small miscount does", () => {
  const huge = { ...tally(0, 0), hero1Wins: 9_000, total: 9_000 };
  const stored = matchup("2026-11", 7, 5, {
    byFormat: { "Classic Constructed": tally(8, 6), Blitz: huge, "Best Site": tally(1, 0), Draft: "x" as never },
    byRated: { rated: huge, unrated: tally(7, 5), maybe: tally(1, 0) },
    byEventType: { Armory: tally(7, 5), Skirmish: { ...tally(1, 0), draws: -5_000 }, Worlds: { ...tally(1, 0), total: "9" as never } },
    byFormatEventType: { "Classic Constructed": { Armory: tally(7, 5), Party: tally(1, 0) }, Blitz: { Armory: huge } },
  });
  const read = trustedMatchup(stored);
  assert.deepEqual(read.byFormat, { "Classic Constructed": tally(8, 6) });
  assert.deepEqual(read.byRated, { unrated: tally(7, 5) });
  assert.deepEqual(read.byEventType, { Armory: tally(7, 5) });
  assert.deepEqual(read.byFormatEventType, { "Classic Constructed": { Armory: tally(7, 5) }, Blitz: {} });
  assert.equal(read.total, 12);
  assert.deepEqual(published([stored], "2026-11"), [{ ...read, updatedAt: "" }], "the daily totals and the live months agree");
});

test("a row too large for a shard is left out, the others are published", () => {
  const small = { text: "a" };
  assert.deepEqual(packShards([small, { text: "b".repeat(900_000) }, small]).flatMap((s) => JSON.parse(s)), [small, small]);
});

test("shards stay under Firestore's 1 MiB limit and lose nothing", () => {
  const rows = Array.from({ length: 5_000 }, (_, i) => ({ i, text: "é".repeat(200) }));
  const shards = packShards(rows);
  assert.ok(shards.length > 1);
  for (const shard of shards) assert.ok(Buffer.byteLength(shard, "utf8") < 1_000_000);
  assert.deepEqual(shards.flatMap((s) => JSON.parse(s)), rows);
  assert.deepEqual(packShards([]), ["[]"]);
});
