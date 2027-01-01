/**
 * What a player has played since their last import, as their opponents' records tell it. All names
 * and numbers here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { importedUntil, missingEvents, type EventRecord, type OwnMatch } from "../src/lib/missing-events";

const armory = "Armory Example Town";
/** A match that an opponent recorded against the player */
const theirs = (date: string, gemEventId?: string, more: Partial<EventRecord> = {}): EventRecord => ({
  by: "90000001",
  date,
  result: "win",
  notes: `${armory} | Round 1`,
  gemEventId,
  createdAt: "2026-12-30T20:00:00Z",
  ...more,
});
/** A match in the player's own list */
const mine = (date: string, gemEventId?: string, more: Partial<OwnMatch> = {}): OwnMatch => ({
  date,
  gemEventId,
  notes: `${armory} | Round 2`,
  createdAt: "2026-12-30T21:00:00Z",
  source: "extension",
  ...more,
});
const found = (since: string, events: number, matches = events) => ({ since, events, matches });
/** With a match from long before on both sides, which shows that the GEM ID is the player's */
const missing = (records: EventRecord[], own: OwnMatch[]) =>
  missingEvents(
    [theirs("2026-01-10", "1"), ...records],
    [mine("2026-01-10", "1", { notes: `${armory} | Round 1`, opponentGemId: "90000001" }), ...own],
  );

test("what was played after the newest import is missing", () => {
  assert.deepEqual(missing([theirs("2026-12-12", "71")], [mine("2026-12-05", "70")]), found("2026-12-05", 1));
  assert.equal(missing([theirs("2026-12-12", "71")], [mine("2026-12-12", "71")]), null);
  assert.equal(missing([], [mine("2026-12-05", "70")]), null);
});

test("what is missing further back is nothing that another import would surely bring", () => {
  const own = [mine("2026-11-01", "60"), mine("2026-12-05", "70")];
  assert.equal(missing([theirs("2026-11-20", "65"), theirs("2026-10-01", "50")], own), null);
});

test("matches logged by hand don't count as an import, but their event is here", () => {
  const byHand = mine("2026-12-20", "", { source: "manual", notes: "" });
  assert.equal(importedUntil([mine("2026-12-05", "70"), byHand]), "2026-12-05");
  const records = [theirs("2026-12-12", "71"), theirs("2026-12-20", "72")];
  assert.deepEqual(missing(records, [mine("2026-12-05", "70"), byHand]), found("2026-12-05", 1));
  // Somebody who never imports isn't told to import again
  assert.equal(missingEvents(records, [byHand]), null);
});

test("GEM's number decides where both have one", () => {
  // It came in while it was running, under the day of that import, and was renamed since
  const running = theirs("2026-12-14", "70", { notes: "Renamed | Round 1", dateGuessed: true });
  assert.equal(missing([running], [mine("2026-12-12", "70")]), null);
  assert.deepEqual(missing([theirs("2026-12-13", "71")], [mine("2026-12-12", "70")]), found("2026-12-12", 1));
});

test("without a number on both sides, the same name on the day after is the same event, a week later it isn't", () => {
  for (const own of [mine("2026-12-12"), mine("2026-12-12", "70")]) {
    assert.equal(missing([theirs("2026-12-13")], [own]), null);
    assert.deepEqual(missing([theirs("2026-12-19")], [own]), found("2026-12-12", 1));
  }
  assert.equal(missing([theirs("2026-12-13", "71")], [mine("2026-12-12")]), null);
});

test("so is the same opponent on the day after, whatever the event is called", () => {
  const other = { notes: "ProQuest Example City | Round 1" };
  const own = mine("2026-12-12", "", other);
  assert.deepEqual(missing([theirs("2026-12-13")], [own]), found("2026-12-12", 1));
  assert.equal(missing([theirs("2026-12-13")], [{ ...own, opponentGemId: "90000001" }]), null);
});

test("an opponent's record can stand under the day of their import", () => {
  const own = [mine("2026-12-05", "70")];
  const guessed = { dateGuessed: true };
  assert.equal(missing([theirs("2026-12-12", "", guessed)], own), null);
  assert.deepEqual(missing([theirs("2026-12-19", "", guessed)], own), found("2026-12-05", 1));
  // With a number there's no doubt, also on the evening of the event itself
  const sameEvening = { createdAt: "2026-12-12T23:30:00Z" };
  assert.deepEqual(missing([theirs("2026-12-12", "71", sameEvening)], own), found("2026-12-05", 1));
});

test("an event counts once, with every match that was brought in", () => {
  const records = [
    theirs("2026-12-12", "71"),
    theirs("2026-12-12", "71", { by: "90000002", notes: "ARMORY  Example Town | Round 2" }),
    // By paste, so without a number
    theirs("2026-12-12", "", { by: "90000003", notes: `${armory} | Round 3` }),
    // The same match from a second account of the same person
    theirs("2026-12-12", "71"),
    theirs("2026-12-19", "75", { by: "90000004" }),
  ];
  assert.deepEqual(missing(records, [mine("2026-11-28", "60")]), found("2026-11-28", 2, 4));
});

test("byes and records without a day tell nothing", () => {
  const own = [mine("2026-12-05", "70")];
  assert.equal(missing([theirs("2026-12-12", "71", { result: "bye" }), theirs("", "72")], own), null);
  assert.equal(missingEvents([theirs("2026-12-12", "71")], [mine("")]), null);
});

test("the GEM ID is the player's if one of their matches is in an opponent's list as well", () => {
  const records = [theirs("2026-12-05", "70", { notes: `${armory} | Round 3` }), theirs("2026-12-12", "71")];
  const own = (notes: string, opponentGemId?: string) => [mine("2026-12-05", "70", { notes, opponentGemId })];
  assert.deepEqual(missingEvents(records, own(`${armory} | Round 3`, "90000001")), found("2026-12-05", 1));
  // Somebody who was there, too, and met the same opponent in another round
  assert.equal(missingEvents(records, own(`${armory} | Round 2`, "90000001")), null);
  assert.equal(missingEvents(records, own(`${armory} | Round 3`, "90000002")), null);
  assert.equal(missingEvents(records, own(`${armory} | Round 3`)), null);
  assert.equal(
    missingEvents([theirs("2026-12-05", "70", { notes: armory }), records[1]], own(armory, "90000001")),
    null,
  );
});
