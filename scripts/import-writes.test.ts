/**
 * How an import is cut into pieces for the database (src/lib/firestore-storage.ts).
 *
 * Usage:  npx tsx --test scripts/import-writes.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import "./firebase-env"; // before anything that starts Firebase
import { inBatches } from "@/lib/firestore-storage";

/** One letter per match, the same one for matches of one event */
const cut = (matches: string, size: number) =>
  inBatches(
    [...matches].map((event) => ({ event })),
    size,
  ).map((piece) => piece.map((w) => w.event).join(""));

test("an event's matches are saved together, and with as many other events as fit", () => {
  assert.deepEqual(cut("aabbbcc", 10), ["aabbbcc"]);
  assert.deepEqual(cut("aabbbcc", 5), ["aabbb", "cc"]);
  assert.deepEqual(cut("aabbbcc", 4), ["aa", "bbb", "cc"]);
  assert.deepEqual(cut("", 4), []);
});

test("more than fits into one piece is still saved", () => {
  assert.deepEqual(cut("aaaaab", 2), ["aa", "aa", "ab"]);
});
