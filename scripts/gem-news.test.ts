/**
 * Updates from GEM: what counts as new, what stays away, and when to look again
 * (`npx tsx --test scripts/gem-news.test.ts`). All names here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { allStored, isSeen, matchesOf, newsSince, remember, whatToImport } from "@/lib/gem-news";
import { toPayload, type GemEvent } from "@/lib/gem-reader";
import {
  getGemState,
  isDue,
  isUpToDate,
  keepForGem,
  NOTHING,
  showGemFor,
  type GemMemory,
} from "@/lib/gem-update-state";
import { planImport } from "@/lib/match-dedup";
import type { MatchRecord } from "@/types";

const PLAYER = "90000001";

/** An event as the reader brings it: an Armory with three rounds, all won. */
function armory(
  id: number,
  { rounds = 3, ...over }: Partial<GemEvent> & { rounds?: number; [more: string]: unknown } = {},
) {
  return {
    gemEventId: String(id),
    name: `Friday Armory ${id}`,
    date: "2026-12-11",
    hero: "Unknown",
    venue: "Card Shop",
    eventType: "Armory",
    format: "Classic Constructed",
    matches: Array.from({ length: rounds }, (_, i) => ({
      round: i + 1,
      roundLabel: "",
      opponent: `Example, Sam ${i}`,
      opponentGemId: `1000000${i}`,
      result: "win",
    })),
    ...(over.date === "" && { running: true }),
    ...over,
  } as GemEvent;
}
const from = (...events: GemEvent[]) => matchesOf(toPayload(events, PLAYER, "2.6.0 auto"));
const stored = (...events: GemEvent[]): MatchRecord[] =>
  from(...events).map((m, i) => ({ ...m, id: `match-${i}`, createdAt: "2026-12-12T00:00:00.000Z" }));
const byHand = (date: string): MatchRecord => ({
  ...stored(armory(0, { date, rounds: 1 }))[0],
  id: "by-hand",
  source: "manual",
  gemEventId: undefined,
  notes: "Armory at the usual place",
});

/** What comes in by itself of these events. Without `lastRead` it's the first look. */
function look(
  events: GemEvent[],
  here: MatchRecord[],
  { deleted = [], lastRead }: { deleted?: MatchRecord[]; lastRead?: string } = {},
) {
  const offers = events.map((e) => ({ matches: from(e), isUnseen: true, noDay: !e.date && !e.running }));
  const { matches, waiting, known } = whatToImport(offers, here, deleted, newsSince(here, lastRead));
  const { fresh, completions } = planImport(here, matches);
  return { rounds: fresh.map((m) => m.notes), completed: completions.length, waiting, known };
}
const all = (id: number) => [1, 2, 3].map((round) => `Friday Armory ${id} | Round ${round}`);
const NOTHING_NEW = { rounds: [], completed: 0, waiting: false };

const dec4 = armory(4, { date: "2026-12-04" });
const dec11 = armory(11);
const dec18 = armory(18, { date: "2026-12-18" });

test("only what isn't here yet comes in", () => {
  assert.deepEqual(look([dec11], stored(dec11)), { ...NOTHING_NEW, known: 3 });
  assert.deepEqual(look([dec18, dec11], stored(dec11)), { rounds: all(18), completed: 0, waiting: false, known: 3 });
  assert.equal(from(dec18)[0].extensionVersion, "2.6.0 auto", "can be told from imports by hand");
});

test("a player without matches gets the whole history", () => {
  assert.deepEqual(look([dec18, dec11, dec4], []).rounds, [...all(18), ...all(11), ...all(4)]);
});

test("an older event that isn't here waits for the player", () => {
  const first = look([dec18, dec11, dec4], stored(dec11));
  assert.deepEqual(first.rounds, all(18));
  assert.ok(first.waiting);
  // Of an event that is here, a round that is missing was taken off
  const [, ...two] = stored(dec4);
  assert.deepEqual(look([dec11, dec4], [...stored(dec11), ...two]), { ...NOTHING_NEW, known: 5 });
});

test("what a store reports late comes in, as the last look got to an older day", () => {
  const { rounds, waiting } = look([dec18, dec11, dec4], stored(dec18, dec4), { lastRead: "2026-12-04" });
  assert.deepEqual(rounds, all(11));
  assert.ok(!waiting);
});

test("two events on one day, one of them here", () => {
  const evening = armory(12, { name: "Skirmish" });
  const { rounds, waiting } = look([evening, dec11], stored(dec11));
  assert.deepEqual(rounds, ["Skirmish | Round 1", "Skirmish | Round 2", "Skirmish | Round 3"]);
  assert.ok(!waiting);
});

test("an event on a day that was logged by hand waits, as it would be here twice", () => {
  const here = [...stored(dec11), byHand("2026-12-18")];
  const sunday = armory(20, { date: "2026-12-20" });
  const { rounds, waiting } = look([sunday, dec18, dec11], here);
  assert.deepEqual(rounds, all(20));
  assert.ok(waiting);
});

test("an old import without GEM's numbers, a day off, isn't added a second time", () => {
  const old = stored(dec18).map((m) => ({ ...m, id: `old-${m.id}`, date: "2026-12-17", gemEventId: undefined }));
  assert.deepEqual(look([dec18, dec11], [...stored(dec11), ...old]), { ...NOTHING_NEW, waiting: true, known: 3 });
});

test("an event that is over but has no day waits, as it would be saved under today's date", () => {
  const unclear = { ...dec18, date: "" };
  assert.deepEqual(look([unclear, dec11], stored(dec11)), { ...NOTHING_NEW, waiting: true, known: 3 });
  assert.deepEqual(look([unclear], stored(dec18)), { ...NOTHING_NEW, known: 3 });
});

test("with only matches logged by hand here, the first import is looked over", () => {
  assert.deepEqual(look([dec18, dec11], [byHand("2025-03-02")]), { ...NOTHING_NEW, waiting: true, known: 0 });
  // From then on the last look tells what is news
  assert.deepEqual(look([dec18], [byHand("2025-03-02")], { lastRead: "2026-12-11" }).rounds, all(18));
});

test("somebody else's history has nothing in common with what is here", () => {
  const others = armory(30, { date: "2026-12-19" });
  assert.equal(look([others], stored(dec11)).known, 0);
});

test("an event that is still going on gets its next round, and its day once it's over", () => {
  const friday = stored(armory(3, { date: "", rounds: 2 }));
  assert.ok(friday.every((m) => m.dateGuessed));
  const later = look([armory(3, { date: "" })], friday);
  assert.deepEqual(later.rounds, ["Friday Armory 3 | Round 3"]);
  assert.equal(look([armory(3, { date: "2026-12-18" })], stored(armory(3, { date: "" }))).completed, 3);

  // Also when newer events have pushed it back in the meantime
  const pushedBack = look([dec18, armory(3, { date: "2026-12-01" })], [...friday, ...stored(dec18)]);
  assert.deepEqual(pushedBack.rounds, ["Friday Armory 3 | Round 3"]);
});

test("a hero that GEM learns later comes in, too", () => {
  assert.equal(look([{ ...dec4, hero: "Dash, Inventor Extraordinaire" }], stored(dec11, dec4)).completed, 3);
});

test("what the player deleted stays away, and doesn't wait either", () => {
  const nothing = { ...NOTHING_NEW, known: 3 };
  assert.deepEqual(look([dec18, dec11], stored(dec11), { deleted: stored(dec18) }), nothing);
  assert.deepEqual(look([dec11, dec4], stored(dec11), { deleted: stored(dec4) }), nothing);
  // One of its rounds is enough: the event isn't here, so all of it was taken off
  assert.deepEqual(look([dec18, dec11], stored(dec11), { deleted: stored(dec18).slice(1, 2) }), nothing);
  // A single round, while the event is still here
  const [one, two, three] = stored(dec18);
  assert.deepEqual(look([dec18], [one, three], { deleted: [two] }), { ...NOTHING_NEW, known: 2 });
});

test("an event is known as long as it looks the same", () => {
  const seen = remember([armory(1)], {});
  assert.ok(isSeen(armory(1), seen));
  assert.ok(!isSeen(armory(2), seen));
  assert.ok(!isSeen(armory(1, { rounds: 4 }), seen), "another round");
  assert.ok(!isSeen(armory(1, { date: "2026-12-12" }), seen), "its day");
  assert.ok(!isSeen(armory(1, { hero: "Dash, Inventor Extraordinaire" }), seen), "its hero");
});

test("an event that was there at the last look brings nothing, and doesn't make its day unclear", () => {
  const evening = armory(12, { name: "Skirmish" });
  const offers = [
    { matches: from(evening), isUnseen: true },
    { matches: from(dec11), isUnseen: false },
    { matches: from(dec4), isUnseen: false },
  ];
  const { matches, waiting } = whatToImport(offers, stored(dec11), [], "2026-12-04");
  assert.deepEqual(
    matches.map((m) => m.notes),
    ["Skirmish | Round 1", "Skirmish | Round 2", "Skirmish | Round 3"],
  );
  assert.ok(!waiting);
});

test("the newest events are kept, running ones before all others", () => {
  const history = Array.from({ length: 70 }, (_, i) => armory(100 - i));
  const seen = remember([...history, armory(500, { date: "" }), armory(0, { gemEventId: "" })], {
    "7": "3|2026-01-02|Unknown",
  });
  assert.equal(Object.keys(seen).length, 60);
  assert.ok("500" in seen && "100" in seen);
  assert.ok(!("7" in seen) && !("" in seen) && !("31" in seen));
  assert.deepEqual(remember([armory(8)], { "7": "3|2026-01-02|Unknown" }), {
    "8": "3|2026-12-11|Unknown",
    "7": "3|2026-01-02|Unknown",
  });
});

test("events without results are nothing to fetch", () => {
  assert.ok(allStored(from(armory(1, { rounds: 0 })), []));
  assert.ok(allStored(from(armory(1)), stored(armory(1))));
  assert.ok(!allStored(from(armory(1)), stored(armory(1, { rounds: 2 }))));
});

test("a second day is marked as it is on the import page", () => {
  const calling = armory(9, { name: "Calling Example City", eventType: "Calling", rounds: 14 });
  assert.ok(from(calling).some((m) => m.day2));
  assert.ok(from(armory(1)).every((m) => m.day2 === undefined));
});

test("looks every half hour, sooner after no answer, and at once after signing in at GEM", () => {
  const now = Date.UTC(2026, 11, 31, 12);
  const due = (memory: GemMemory, signingIn = false) => isDue({ ...NOTHING, signingIn, memory }, now);
  const ago = (minutes: number) => now - minutes * 60_000;
  assert.ok(!due({}), "not asked yet");
  assert.ok(!due({ on: false }));
  assert.ok(due({ on: true }), "never looked");
  assert.ok(!due({ on: true, triedAt: ago(29) }));
  assert.ok(due({ on: true, triedAt: ago(30) }));
  assert.ok(!due({ on: true, triedAt: ago(9), trouble: "no-answer" }));
  assert.ok(due({ on: true, triedAt: ago(10), trouble: "no-answer" }));
  assert.ok(!due({ on: true, triedAt: ago(1), trouble: "signed-out" }));
  assert.ok(due({ on: true, triedAt: ago(1), trouble: "signed-out" }, true));
  assert.ok(due({ on: true, triedAt: now + 60_000 }), "the clock was set back");
  assert.ok(!due({ on: false, trouble: "signed-out" }, true));
});

test("up to date means: on, no trouble, and looked within a day", () => {
  const now = Date.UTC(2026, 11, 31, 12);
  const is = (memory: GemMemory) => isUpToDate({ ...NOTHING, memory }, now);
  assert.ok(is({ on: true, checkedAt: now - 23 * 3_600_000 }));
  assert.ok(!is({ on: true, checkedAt: now - 25 * 3_600_000 }));
  assert.ok(!is({ on: true, checkedAt: now, trouble: "signed-out" }));
  assert.ok(!is({ on: false, checkedAt: now }));
  assert.ok(!is({ on: true }));
});

test("news nobody puts away is gone after two days", () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  const hours = (n: number) => Date.now() - n * 3_600_000;
  keepForGem("wren", () => ({ on: true, news: { ids: ["a"], at: hours(47), achievements: [] } }));
  showGemFor("wren");
  assert.deepEqual(getGemState().memory.news?.ids, ["a"]);
  keepForGem("wren", (memory) => ({ ...memory, news: { ...memory.news!, at: hours(49) } }));
  showGemFor("wren");
  assert.deepEqual(getGemState().memory, { on: true });
});
