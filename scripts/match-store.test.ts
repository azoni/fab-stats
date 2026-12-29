/**
 * The shared list of the player's own matches (src/lib/match-store.ts).
 *
 * Usage:  npx tsx --test scripts/match-store.test.ts
 */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { MatchRecord } from "../src/types";
import { addOpponentHeroes, forgetMatches, getStoredMatches, loadMatches, storeMatches, subscribeToMatches } from "../src/lib/match-store";

const list = (...ids: string[]) => ids.map((id) => ({ id })) as MatchRecord[];
const ids = (uid: string) => getStoredMatches(uid)?.map((m) => m.id) ?? null;

/** A database that answers only when told to */
function slowDatabase(...answers: MatchRecord[][]) {
  const waiting: (() => void)[] = [];
  let reads = 0;
  return {
    read: () => new Promise<MatchRecord[]>((resolve) => {
      const answer = answers[Math.min(reads++, answers.length - 1)];
      waiting.push(() => resolve(answer));
    }),
    answer: async () => {
      waiting.shift()?.();
      await new Promise((resolve) => setImmediate(resolve));
    },
    reads: () => reads,
  };
}

beforeEach(() => {
  storeMatches("nobody", []);
});

test("a list belongs to one player", () => {
  storeMatches("wren", list("a", "b"));
  assert.deepEqual(ids("wren"), ["a", "b"]);
  assert.equal(ids("bo"), null);
  assert.equal(getStoredMatches(undefined), null);
});

test("two components asking at the same time cause one read", async () => {
  const db = slowDatabase(list("a"));
  const both = Promise.all([loadMatches("wren", db.read), loadMatches("wren", db.read)]);
  await db.answer();
  await both;
  assert.equal(db.reads(), 1);
  assert.deepEqual(ids("wren"), ["a"]);
});

test("an import while the list is loading: it is read again, the old answer never shows", async () => {
  const db = slowDatabase(list("a"), list("a", "imported"));
  const shown: (string[] | null)[] = [];
  const unsubscribe = subscribeToMatches(() => shown.push(ids("wren")));
  const loading = loadMatches("wren", db.read);
  forgetMatches("wren");
  await db.answer();
  await db.answer();
  await loading;
  unsubscribe();
  assert.equal(db.reads(), 2);
  assert.deepEqual(shown, [null, ["a", "imported"]]);
});

test("everybody hears when a list is replaced or forgotten, until they leave", () => {
  const heard: (string[] | null)[] = [];
  const unsubscribe = subscribeToMatches(() => heard.push(ids("wren")));
  storeMatches("wren", list("a"));
  forgetMatches("wren");
  unsubscribe();
  storeMatches("wren", list("b"));
  assert.deepEqual(heard, [["a"], null]);
});

test("forgetting somebody else's list keeps this one", () => {
  storeMatches("wren", list("a"));
  forgetMatches("bo");
  assert.deepEqual(ids("wren"), ["a"]);
});

test("opponents' heroes go into the list, and those matches come back as it has them", () => {
  const [a, b, c, d] = list("a", "b", "c", "d");
  // While they were looked up, the player picked their hero for a and the opponent's for b,
  // and another page read the list again when c was saved already
  const now = [{ ...a, heroPlayed: "Fai" }, { ...b, opponentHero: "Kano" }, { ...c, opponentHero: "Katsu" }, d];
  storeMatches("wren", now);
  const heroes = new Map(["a", "b", "c", "deleted"].map((id) => [id, "Katsu"]));
  assert.deepEqual(addOpponentHeroes("wren", heroes), [{ ...now[0], opponentHero: "Katsu" }, now[2]]);
  assert.deepEqual(getStoredMatches("wren"), [{ ...now[0], opponentHero: "Katsu" }, ...now.slice(1)]);
  assert.equal(addOpponentHeroes("bo", heroes), null);
  assert.deepEqual(ids("wren"), ["a", "b", "c", "d"]);
});

test("a failed read is reported, and the next one starts over", async () => {
  await assert.rejects(loadMatches("wren", async () => { throw new Error("offline"); }), /offline/);
  assert.equal(ids("wren"), null);
  await loadMatches("wren", async () => list("a"));
  assert.deepEqual(ids("wren"), ["a"]);
});
