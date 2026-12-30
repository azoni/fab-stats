/** Counting the years of all players for the Wrapped packs, with a small database in memory. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Firestore } from "firebase-admin/firestore";
import type { WrappedRanks } from "@/lib/wrapped-cards";
import { countYears, YEARS } from "../netlify/functions/lib/wrapped-count";

const step = async (...args: Parameters<typeof countYears>) => (await countYears(...args))!;

type Docs = Record<string, Record<string, unknown>>;
const PUBLISHED = "community/_wrapped_2026";
const DECEMBER = "2026-12-30T12:00:00.000Z";
const later = (minutes: number) => new Date(Date.parse(DECEMBER) + minutes * 60_000);

/** As much of Firestore as this needs. `asked` holds what was read, `broken` what can't be. */
function database(docs: Docs) {
  const asked: string[] = [];
  const broken = new Set<string>();
  const snapshot = (path: string) => ({
    id: path.split("/").at(-1)!,
    data: () => docs[path],
    get: (field: string) => docs[path]?.[field],
  });
  const reference = (path: string) => ({ path, get: async () => snapshot(path) });
  type Test = [field: string, op: string, value: string];
  const passes = (path: string, [field, op, value]: Test) => {
    const has = String(docs[path][field]);
    return op === ">=" ? has >= value : op === "<=" ? has <= value : has > value;
  };
  const query = (list: string, tests: Test[]): object => ({
    where: (...test: Test) => query(list, [...tests, test]),
    select: () => query(list, tests),
    doc: (id: string) => reference(`${list}/${id}`),
    get: async () => {
      asked.push(list);
      if (broken.has(list)) throw new Error("no answer");
      const paths = Object.keys(docs).filter((p) => p.slice(0, p.lastIndexOf("/")) === list);
      return { docs: paths.filter((p) => tests.every((t) => passes(p, t))).map(snapshot) };
    },
  });
  const db = {
    collection: (list: string) => query(list, []),
    doc: reference,
    getAll: async (...refs: { path: string }[]) => refs.map((r) => snapshot(r.path)),
    batch: () => {
      const steps: (() => void)[] = [];
      return {
        set: ({ path }: { path: string }, data: object) =>
          steps.push(() => (docs[path] = structuredClone(data) as Docs[string])),
        delete: ({ path }: { path: string }) => steps.push(() => delete docs[path]),
        commit: async () => steps.forEach((step) => step()),
      };
    },
  };
  return { db: db as unknown as Firestore, docs, asked, broken };
}

const entry = (totalMatches: number, updatedAt = "2026-12-01T00:00:00.000Z") => ({
  totalMatches,
  updatedAt,
  displayName: "Rin",
});
function addMatches(docs: Docs, uid: string, count: number, date = "2026-05-02") {
  for (let i = 0; i < count; i++) {
    const at = `users/${uid}/matches/${date}-${i}`;
    docs[at] = {
      date,
      result: "win",
      format: "Blitz",
      heroPlayed: "Fang",
      opponentName: `Opponent ${i}`,
      notes: `Armory | Round ${i}`,
    };
  }
}
/** 120 players with 5 to 124 matches, and one with too few */
function community() {
  const docs: Docs = { "leaderboard/few": entry(2) };
  addMatches(docs, "few", 2);
  for (let i = 0; i < 120; i++) {
    docs[`leaderboard/player${i}`] = entry(5 + i);
    addMatches(docs, `player${i}`, 5 + i);
  }
  return database(docs);
}
const published = (docs: Docs): WrappedRanks => JSON.parse(String(docs[PUBLISHED].data));

test("nothing is published before everybody is counted, and then only sorted numbers", async () => {
  const { db, docs } = community();
  assert.equal((await step(db, later(0), 0)).left, 121, "no time at all");
  assert.ok(!(PUBLISHED in docs));

  const { left, players } = await step(db, later(10));
  assert.deepEqual([left, players], [0, 120]);
  const { stats, heroes, ...rest } = published(docs);
  assert.deepEqual(rest, { year: 2026, day: "2026-12-30", players: 120 });
  assert.equal(stats.matches.length, 99);
  assert.equal(stats.matches[49], 65, "half of them have fewer");
  assert.equal(heroes.Fang.length, 49);
  assert.doesNotMatch(String(docs[PUBLISHED].data), /player\d|Rin|Opponent /);
});

test("whoever imports is counted again, and nobody else", async () => {
  const { db, docs, asked } = community();
  await step(db, later(0));
  asked.length = 0;
  assert.deepEqual(await step(db, later(10)), {
    year: "2026",
    looked: 0,
    counted: 0,
    gone: 0,
    left: 0,
    players: 0,
  });
  assert.deepEqual(asked, ["leaderboard"]);

  // The entry is written anew by an import, and also when somebody only looks in
  docs["leaderboard/player3"] = entry(8, later(12).toISOString());
  docs["leaderboard/player0"] = entry(405, later(12).toISOString());
  addMatches(docs, "player0", 400, "2026-12-29");
  asked.length = 0;
  assert.equal((await step(db, later(20))).counted, 1);
  assert.deepEqual(asked, ["leaderboard", "users/player0/matches"]);
  assert.equal(published(docs).stats.matches[98], 124);
  assert.equal(published(docs).stats.matches[0], 7, "the one with 5 has 405 now");
});

test("matches of another year don't count", async () => {
  const { db, docs } = community();
  addMatches(docs, "few", 50, "2025-12-31");
  addMatches(docs, "few", 50, "2027-01-01");
  assert.equal((await step(db, later(0))).players, 120);
  // In January it's still about the year before
  assert.equal((await step(db, new Date("2027-01-20T00:00:00Z"))).year, "2026");
  assert.equal(await countYears(db, new Date("2027-02-01T00:00:00Z")), null);
});

test("a deleted account is gone after a day at the latest", async () => {
  const { db, docs } = community();
  await step(db, later(0));
  delete docs["leaderboard/player7"];
  assert.equal((await step(db, later(10))).gone, 0);
  const next = await step(db, later(25 * 60));
  assert.deepEqual([next.looked, next.counted, next.gone, next.players], [120, 0, 1, 119]);
  assert.doesNotMatch(String(docs[`${YEARS}/2026_0`].data), /player7"/);
});

test("a player who can't be read is tried again, one whose matches make no sense is left out", async () => {
  const { db, docs, broken } = community();
  await step(db, later(0));
  docs["leaderboard/player1"] = entry(500, later(5).toISOString());
  docs["leaderboard/player2"] = entry(501, later(5).toISOString());
  docs["users/player2/matches/odd"] = { date: "2026-06-01", result: "win", notes: 17, heroPlayed: {} };
  broken.add("users/player1/matches");
  const { warn } = console;
  console.warn = () => {};
  try {
    const first = await step(db, later(10));
    assert.deepEqual([first.counted, first.left, first.players], [1, 1, 119]);
    broken.clear();
    const second = await step(db, later(20));
    assert.deepEqual([second.counted, second.left, second.players], [1, 0, 119]);
    assert.equal((await step(db, later(30))).looked, 0);
  } finally {
    console.warn = warn;
  }
});
