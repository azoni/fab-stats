/**
 * The duplicate check of every import (`npx tsx --test scripts/dedup-consistency.test.ts`).
 *
 * The same GEM match has to be recognised however it was imported before, or a first
 * full sync would add everything a second time. And two different matches must never
 * pass for one, or a match would be lost. All names here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGemCsv } from "@/lib/gem-import";
import { parseExtensionJson, parseDate, parseGemPaste } from "@/lib/gem-paste-import";
import {
  completesHeroes, findCopies, importIntoList, isNoticeable, matchFingerprint, missingDetails, otherSide, planImport, sharedRoundKey,
} from "@/lib/match-dedup";
import { roundKey, withRound } from "@/lib/match-notes";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";

type Draft = Omit<MatchRecord, "id" | "createdAt">;

const EVENT = "Friday Armory Example Town";
/** One stored or incoming match. By default round 1 of an Armory, won against Sam Example. */
function match(over: Partial<MatchRecord> & { round?: string } = {}): MatchRecord {
  const { round = "Round 1", ...rest } = over;
  return {
    id: "",
    createdAt: "2026-07-16T00:00:00.000Z",
    date: "2026-07-15",
    heroPlayed: "Unknown",
    opponentHero: "Unknown",
    opponentName: "Example, Sam",
    opponentGemId: "10000001",
    result: MatchResult.Win,
    format: GameFormat.ClassicConstructed,
    notes: `${EVENT} | ${round}`,
    ...rest,
  };
}
const isCopy = (stored: MatchRecord, incoming: MatchRecord) => findCopies([stored], [incoming]).size === 1;

// ── The parsers ─────────────────────────────────────────────────

// Four rounds in three events, one named "PQ" and one "RtN", as CSV and as extension data
const RAW = [
  { event: "Friday Night Armory", rawDate: "Jul. 15, 2026", date: "2026-07-15", opp: "Sam Example", gid: "10000001", round: 1, result: "Win", rating: "+10" },
  { event: "Friday Night Armory", rawDate: "Jul. 15, 2026", date: "2026-07-15", opp: "Kim Sample", gid: "10000002", round: 2, result: "Loss", rating: "-8" },
  { event: "PQ Example Town", rawDate: "Aug. 2, 2026", date: "2026-08-02", opp: "Alex Test", gid: "10000003", round: 3, result: "Win", rating: "+12" },
  { event: "RtN Qualifier", rawDate: "Aug. 9, 2026", date: "2026-08-09", opp: "Robin Demo", gid: "10000004", round: 4, result: "Draw", rating: "+1" },
];
const quoted = (cells: string[]) => cells.map((v) => `"${v.replace(/"/g, '""')}"`).join(",");
const csvOf = (rows: typeof RAW) =>
  parseGemCsv(
    [
      quoted(["Event Name", "Event Date", "Opponent", "Result", "Round", "Rating Change"]),
      ...rows.map((r) => quoted([r.event, r.rawDate, `${r.opp} (${r.gid})`, r.result, String(r.round), r.rating])),
    ].join("\n"),
  ).matches;
const extensionOf = (matches: Record<string, unknown>[]) =>
  parseExtensionJson(JSON.stringify({ fabStatsVersion: 2, matches })).events.flatMap((e) => e.matches);
const EXTENSION = extensionOf(
  RAW.map((r) => ({
    event: r.event, date: r.date, venue: "Card Shop", eventType: "Armory", format: "Classic Constructed", hero: "Unknown",
    round: r.round, roundLabel: "", opponent: r.opp, opponentGemId: r.gid, result: r.result.toLowerCase(),
    gemEventId: `${r.event}-${r.date}`, extensionVersion: "2.3.0",
  })),
);

test("extension and site read dates alike", () => {
  // Copy of parseDate in extension/gem-reader.js
  const extensionDate = (text: string) => {
    const cleaned = text.replace(/,?\s*\d{1,2}:\d{2}\s*(AM|PM)?\s*$/i, "").trim().replace(/(\w{3})\.\s/, "$1 ");
    const d = new Date(cleaned + " UTC");
    return isNaN(d.getTime()) ? "" : d.toISOString().split("T")[0];
  };
  for (const raw of ["Jul. 15, 2026", "July 15, 2026, 11:00 AM", "Aug. 2, 2026", "December 31, 2025"]) {
    assert.match(extensionDate(raw), /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(extensionDate(raw), parseDate(raw), raw);
  }
});

test("a CSV history and an extension sync are the same matches", () => {
  const csv = csvOf(RAW);
  assert.equal(csv.length, 4);
  assert.equal(EXTENSION.length, 4);
  assert.equal(planImport(csv, EXTENSION).fresh.length, 0, "nothing new after the CSV");
  assert.equal(planImport(EXTENSION, csv).fresh.length, 0, "nothing new after the extension");
  assert.deepEqual(planImport(csv.slice(0, 2), EXTENSION).fresh, EXTENSION.slice(2), "only what was missing");
  assert.equal(new Set(EXTENSION.map(matchFingerprint)).size, 4);
});

test("the round of the cut is one round, however it's written", () => {
  for (const r of ["Round P1", "P2", "Playoff", "Top 8", "Round Top 8", "Top 16", "Quarterfinals", "Semi Finals", "Finals"]) assert.equal(roundKey(r), "P", r);
  assert.equal(roundKey("Round 3"), "3");
  assert.equal(roundKey("Round 10"), "10");
  for (const r of ["", "Round 0", "Round"]) assert.equal(roundKey(r), "", r);
  assert.equal(roundKey("Skirmish"), "skirmish");
  assert.equal(withRound("PQ Example Town | Round 6 | Rating: +4", "Round P1"), "PQ Example Town | Round P1 | Rating: +4");
  assert.equal(withRound("SUN | 2:00PM | Blitz | Playoff", "Round P2"), "SUN | 2:00PM | Blitz | Round P2");
  for (const stored of ["Playoff", "Round P2", "Finals", "Top 8"]) {
    assert.ok(isCopy(match({ round: stored }), match({ round: "Round P2" })), stored);
  }
});

test("the pages give the cut its numbers", () => {
  const cut = extensionOf([
    { event: EVENT, date: "2026-07-15", round: 5, roundLabel: "", opponent: "Example, Sam", opponentGemId: "10000001", result: "win" },
    { event: EVENT, date: "2026-07-15", round: 1, roundLabel: "Playoff", opponent: "Sample, Kim", opponentGemId: "10000002", result: "win" },
    { event: EVENT, date: "2026-07-15", round: 2, roundLabel: "Playoff", opponent: "Test, Alex", opponentGemId: "10000003", result: "loss" },
    { event: EVENT, date: "2026-07-15", round: 0, roundLabel: "Playoff", opponent: "Demo, Robin", opponentGemId: "10000004", result: "loss" },
    { event: EVENT, date: "2026-07-15", round: 3, roundLabel: "Finals", opponent: "Demo, Jo", opponentGemId: "10000005", result: "loss" },
  ]).map((m) => m.notes);
  assert.deepEqual(cut, ["Round 5", "Round P1", "Round P2", "Playoff", "Finals"].map((r) => `${EVENT} | ${r}`));
});

test("copy and paste agrees with the extension about the cut", () => {
  const pasted = parseGemPaste(
    [EVENT, "July 15, 2026, 6:00 PM", "Card Shop", "Rated", "Round\tOpponent\tResult", "1\tExample, Sam (10000001)\tWin", "Playoff", "Playoff\tOpponent\tResult", "1\tSample, Kim (10000002)\tLoss"].join("\n"),
  ).events.flatMap((e) => e.matches);
  assert.equal(pasted.length, 2);
  const synced = [match({}), match({ round: "Round P1", opponentName: "Sample, Kim", opponentGemId: "10000002", result: MatchResult.Loss })];
  assert.deepEqual(planImport(pasted, synced).fresh, []);
});

// ── The same match ──────────────────────────────────────────────

test("an event GEM renamed or moved to another day is still the same", () => {
  const stored = match({ gemEventId: "439750", notes: "Example Championship | Round 1", date: "2026-06-12" });
  assert.ok(isCopy(stored, match({ gemEventId: "439750", notes: "Example Championship 2026 | Round 1", date: "2026-06-13" })));
  assert.ok(!isCopy({ ...stored, gemEventId: undefined }, match({ gemEventId: "439750", notes: "Example Championship 2026 | Round 1", date: "2026-06-13" })));
});

test("an opponent who renamed themselves is still the same opponent", () => {
  assert.ok(isCopy(match({}), match({ opponentName: "Example, Samantha" })));
  assert.ok(isCopy(match({ opponentName: "Sam Example" }), match({ opponentName: "Example, Sam" })), "name order of the CSV");
  assert.ok(!isCopy(match({}), match({ opponentGemId: "10000009", opponentName: "Someone Else" })));
});

test("a corrected result doesn't bring the old one back", () => {
  // With GEM's event number the event, the round and the opponent are enough
  assert.ok(isCopy(match({ gemEventId: "5" }), match({ gemEventId: "5", result: MatchResult.Draw })));
  // Without it: the player's edit, in an event the import otherwise knows
  const second = match({ round: "Round 2", opponentName: "Sample, Kim", opponentGemId: "10000002" });
  const corrected = match({ result: MatchResult.Draw, editedAt: "2026-07-20T00:00:00.000Z" });
  assert.deepEqual(planImport([corrected, second], [match({}), { ...second }]).fresh, []);
  assert.equal(planImport([{ ...corrected, editedAt: undefined }, second], [match({}), { ...second }]).fresh.length, 1, "never edited: another match");
});

test("a CSV counts on through the cut, the pages start over", () => {
  const swiss = match({ round: "Round 2" });
  const csv = [swiss, match({ round: "Round 6 | Rating: +9" })];
  const pages = [match({ round: "Round 2" }), match({ round: "Round P1" })];
  const plan = planImport(csv, pages);
  assert.deepEqual(plan.fresh, []);
  assert.deepEqual(plan.completions.map((c) => c.details), [{ notes: `${EVENT} | Round P1 | Rating: +9` }], "and the stored one learns it was the cut");
  assert.deepEqual(planImport(pages, csv).fresh, []);
  // Same opponent in the Swiss rounds and in the cut, nothing from a CSV: two matches
  assert.equal(planImport([swiss], pages).fresh.length, 1);
  // The round the player corrected is that round, not the cut, also when the cut comes first
  const other = match({ round: "Round 1", opponentName: "Sample, Kim", opponentGemId: "10000002" });
  const corrected = match({ round: "Round 2 | Rating: -8", editedAt: "2026-07-20T00:00:00.000Z" });
  const cutFirst = planImport([other, corrected, csv[1]], [pages[1], match({ round: "Round 2", result: MatchResult.Loss }), { ...other }]);
  assert.deepEqual(cutFirst.fresh, []);
  assert.deepEqual(cutFirst.completions.map((c) => c.stored), [csv[1]]);
});

// ── Different matches ───────────────────────────────────────────

test("two events of one name on one day stay two events", () => {
  const first = match({ gemEventId: "101", notes: "On Demand | Round 1" });
  const second = match({ gemEventId: "102", notes: "On Demand | Round 1" });
  assert.ok(!isCopy(first, second));
  // One was pasted before GEM's number was known: it belongs to the first that claims it
  const pasted = match({ notes: "On Demand | Round 1" });
  assert.deepEqual(planImport([pasted], [first, second]).fresh, [second]);
  assert.deepEqual(planImport([pasted, second], [first, second]).fresh, []);
  assert.deepEqual(planImport([pasted, second], [second, first]).fresh, []);
});

test("a second event against the same people isn't taken for a corrected first one", () => {
  const stored = match({ notes: "On Demand | Round 1", editedAt: "2026-07-20T00:00:00.000Z" });
  const later = match({ notes: "On Demand | Round 1", result: MatchResult.Loss });
  assert.deepEqual(planImport([stored], [later]).fresh, [later]);
  assert.deepEqual(planImport([stored], [match({ notes: "On Demand | Round 1" }), later]).fresh, [later]);
});

test("other round, opponent, day or event: another match", () => {
  for (const other of [
    { round: "Round 2" },
    { opponentName: "Sample, Kim", opponentGemId: "10000002" },
    { date: "2026-07-22" },
    { notes: "Saturday Armory Example Town | Round 1" },
    { result: MatchResult.Loss },
    { round: "Round P1" },
  ]) assert.ok(!isCopy(match({}), match(other)), JSON.stringify(other));
});

// ── The opponent's side ─────────────────────────────────────────

test("two players' records of one round find each other", () => {
  const key = (event: string, round: string) => sharedRoundKey(match({ notes: `${event} | ${round}` }));
  assert.equal(key("PQ Example Town", "Round 3 | Rating: +4"), key("ProQuest Example Town", "Round 3"));
  assert.equal(key(EVENT, "Playoff"), key(EVENT, "Round P2"));
  assert.notEqual(key(EVENT, "Round 2"), key(EVENT, "Round 3"));

  const mine = (round: string) => match({ round, result: MatchResult.Loss });
  const theirs = (round: string, result = MatchResult.Win) => match({ round, result });
  assert.equal(otherSide(mine("Round 3"), []), undefined);
  assert.equal(otherSide(mine("Round 3"), [theirs("Round 3", MatchResult.Loss)]), undefined);
  const swiss = theirs("Round 3");
  assert.equal(otherSide(mine("Round 3"), [swiss, theirs("Round 3")]), swiss, "imported twice, still one match");

  const cut = [theirs("Round P1"), theirs("Round P2"), theirs("Round P3", MatchResult.Loss)];
  assert.equal(otherSide(mine("Round P2"), cut), cut[1], "the numbers agree");
  assert.equal(otherSide(mine("Playoff"), cut), undefined, "two wins, it could be either");
  assert.equal(otherSide(mine("Playoff"), cut.slice(1)), cut[1], "only one win");
  assert.equal(otherSide(mine("Round P2"), cut.slice(0, 1)), undefined, "that was their round before");
  const unnumbered = theirs("Playoff");
  assert.equal(otherSide(mine("Round P2"), [unnumbered]), unnumbered);
});

// ── Completing what is stored ───────────────────────────────────

test("a copy adds what was missing and changes nothing else", () => {
  const stored = match({ eventType: "Other", editedAt: "2026-07-20T00:00:00.000Z" });
  const copy = match({ heroPlayed: "Baalghor, Omen of the End", venue: "Card Shop", eventType: "Armory", rated: false, gemEventId: "5" });
  assert.deepEqual(missingDetails(stored, copy), { heroPlayed: "Baalghor, Omen of the End", eventType: "Armory", rated: false, venue: "Card Shop", gemEventId: "5" });
  const full = match({ heroPlayed: "Dorinthea", opponentHero: "Katsu", venue: "My Shop", eventType: "Skirmish", rated: true, gemEventId: "5", goingFirst: false, format: GameFormat.Blitz });
  assert.deepEqual(missingDetails(full, { ...copy, opponentHero: "Bravo", goingFirst: true }), {});
  assert.deepEqual(missingDetails(stored, match({ venue: "Players will receive 8 Booster Packs" })), {}, "no prize text as a store");
  assert.deepEqual(missingDetails(match({ round: "Playoff" }), match({ round: "Round P2" })), { notes: `${EVENT} | Round P2` });
  assert.deepEqual(missingDetails(match({ round: "Top 8" }), match({ round: "Round P1" })), {}, "a named round says more");
});

test("GEM's date replaces the day of the import once the event is over", () => {
  const known = match({ date: "2026-07-15", gemEventId: "7" });
  const guess = match({ date: "2026-07-16", gemEventId: "7", dateGuessed: true, createdAt: "2026-07-17T01:00:00.000Z" });
  assert.deepEqual(missingDetails(guess, known), { date: "2026-07-15", dateGuessed: false });
  assert.deepEqual(missingDetails({ ...guess, date: "2026-07-15" }, known), { dateGuessed: false }, "it was right");
  assert.deepEqual(missingDetails(guess, { ...guess, date: "2026-07-18" }), {}, "still running: one guess is as good as the other");
  // Stored before guesses were marked: under the day it was added, in UTC
  assert.deepEqual(missingDetails(match({ date: "2026-07-16", gemEventId: "7" }), known), { date: "2026-07-15" });
  assert.deepEqual(missingDetails(match({ date: "2026-07-14", gemEventId: "7" }), known), {}, "GEM showed that date");
});

test("rounds imported while an event is running join the ones already there", () => {
  const saturday = match({ date: "2026-12-05", gemEventId: "7", dateGuessed: true });
  const sunday = match({ date: "2026-12-06", gemEventId: "7", dateGuessed: true, round: "Round 2" });
  const plan = planImport([saturday], [{ ...saturday, date: "2026-12-06" }, sunday]);
  assert.deepEqual(plan.fresh, [{ ...sunday, date: "2026-12-05" }]);
  assert.deepEqual(plan.completions, []);
  assert.deepEqual(planImport([{ ...saturday, gemEventId: "8" }], [sunday]).fresh, [sunday], "another event");

  const over = [1, 2, 3].map((n) => match({ date: "2026-12-04", gemEventId: "7", round: `Round ${n}` }));
  const done = importIntoList([saturday, ...plan.fresh], over);
  assert.deepEqual(done.matches.map((m) => m.date), ["2026-12-04", "2026-12-04", "2026-12-04"]);
  assert.deepEqual([done.imported, done.completed], [1, 2]);
});

test("community counters hear of a match once, when both heroes are known", () => {
  const done = (stored: MatchRecord, copy: MatchRecord) => planImport([stored], [copy]).completions.map(completesHeroes);
  assert.deepEqual(done(match({ opponentHero: "Katsu" }), match({ heroPlayed: "Dorinthea" })), [true]);
  assert.deepEqual(done(match({}), match({ heroPlayed: "Dorinthea" })), [false]);
  assert.deepEqual(done(match({ opponentHero: "Katsu", heroPlayed: "Dorinthea" }), match({ venue: "Card Shop" })), [false]);
  assert.deepEqual(planImport([match({})], [match({ gemEventId: "5" })]).completions.map(isNoticeable), [false], "a number is nothing to report");
});

test("importing twice into a list changes nothing the second time", () => {
  const drafts: Draft[] = [match({}), match({ round: "Round 2", result: MatchResult.Loss })];
  const once = importIntoList([], drafts);
  assert.equal(once.imported, 2);
  assert.ok(once.matches.every((m) => m.id && m.createdAt));
  const twice = importIntoList(once.matches, drafts);
  assert.deepEqual([twice.imported, twice.completed], [0, 0]);
  assert.deepEqual(twice.matches, once.matches);
  const thrice = importIntoList(once.matches, [match({ heroPlayed: "Dorinthea" })]);
  assert.deepEqual([thrice.imported, thrice.completed, thrice.matches[0].heroPlayed, thrice.matches[0].id], [0, 1, "Dorinthea", once.matches[0].id]);
});
