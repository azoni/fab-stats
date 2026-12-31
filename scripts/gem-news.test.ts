/**
 * Updates from GEM: what counts as new, what stays away, and when to look again
 * (`npx tsx --test scripts/gem-news.test.ts`). All names here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { allStored, isSeen, matchesOf, remember, whatToImport } from "@/lib/gem-news";
import { toPayload, type GemEvent } from "@/lib/gem-reader";
import { getGemState, isDue, keepForGem, NOTHING, showGemFor, type GemMemory } from "@/lib/gem-update-state";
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
    ...over,
  } as GemEvent;
}
const from = (...events: GemEvent[]) => matchesOf(toPayload(events, PLAYER, "2.6.0 auto"));
const stored = (...events: GemEvent[]): MatchRecord[] =>
  from(...events).map((m, i) => ({ ...m, id: `match-${i}`, createdAt: "2026-12-12T00:00:00.000Z" }));
const rounds = (matches: { notes?: string }[]) => matches.map((m) => m.notes);

test("only what isn't here yet comes in", () => {
  assert.deepEqual(whatToImport(from(armory(1)), stored(armory(1)), []), []);
  const next = armory(2, { date: "2026-12-18" });
  assert.deepEqual(rounds(whatToImport(from(next), stored(armory(1)), [])), [
    "Friday Armory 2 | Round 1",
    "Friday Armory 2 | Round 2",
    "Friday Armory 2 | Round 3",
  ]);
  assert.equal(from(next)[0].extensionVersion, "2.6.0 auto", "can be told from imports by hand");
});

test("an event that is still going on gets its next round, and its day once it's over", () => {
  const friday = stored(armory(3, { date: "", rounds: 2 }));
  assert.ok(friday.every((m) => m.dateGuessed));
  const later = planImport(friday, whatToImport(from(armory(3, { date: "" })), friday, []));
  assert.deepEqual(rounds(later.fresh), ["Friday Armory 3 | Round 3"]);

  const evening = stored(armory(3, { date: "" }));
  const over = planImport(evening, whatToImport(from(armory(3, { date: "2026-12-18" })), evening, []));
  assert.equal(over.fresh.length, 0);
  assert.equal(over.completions.length, 3);
});

test("a hero that GEM learns later comes in, too", () => {
  const before = stored(armory(4));
  const withHero = from(armory(4, { hero: "Dash, Inventor Extraordinaire" }));
  assert.equal(planImport(before, whatToImport(withHero, before, [])).completions.length, 3);
});

test("what the player deleted stays away", () => {
  assert.deepEqual(whatToImport(from(armory(1)), [], stored(armory(1))), []);
  const next = armory(2, { date: "2026-12-18" });
  assert.equal(whatToImport(from(armory(1), next), [], stored(armory(1))).length, 3, "the other event comes in");
  const [, second] = stored(armory(1));
  assert.deepEqual(rounds(whatToImport(from(armory(1)), [], [second])), [
    "Friday Armory 1 | Round 1",
    "Friday Armory 1 | Round 3",
  ]);
});

test("an event is known as long as it looks the same", () => {
  const seen = remember([armory(1)], {});
  assert.ok(isSeen(armory(1), seen));
  assert.ok(!isSeen(armory(2), seen));
  assert.ok(!isSeen(armory(1, { rounds: 4 }), seen), "another round");
  assert.ok(!isSeen(armory(1, { date: "2026-12-12" }), seen), "its day");
  assert.ok(!isSeen(armory(1, { hero: "Dash, Inventor Extraordinaire" }), seen), "its hero");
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
