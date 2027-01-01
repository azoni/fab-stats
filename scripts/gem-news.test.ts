/**
 * Updates from GEM: what counts as new, what stays away, and when to look again
 * (`npx tsx --test scripts/gem-news.test.ts`). All names here are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afterReview,
  allStored,
  isSeen,
  matchesOf,
  movedAway,
  readBackTo,
  remember,
  searchBackTo,
  whatToImport,
  type Offer,
  type Seen,
} from "@/lib/gem-news";
import { toPayload, type GemEvent } from "@/lib/gem-reader";
import { getDateOffset, getTodayDateStr } from "@/lib/games/date";
import {
  asksForSignIn,
  comeByThemselves,
  forgetForGem,
  getGemState,
  isDue,
  isUpToDate,
  keepForGem,
  lookOnShow,
  memoryOf,
  NOTHING,
  passToAccount,
  showGemFor,
  type GemMemory,
} from "@/lib/gem-update-state";
import { planImport } from "@/lib/match-dedup";
import { computeEventStats } from "@/lib/stats";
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
const offer = (e: GemEvent): Offer => ({ id: e.gemEventId, matches: from(e), noDay: !e.date && !e.running });
const seen = (...events: GemEvent[]) => remember(events.map(offer), {});
const stored = (...events: GemEvent[]): MatchRecord[] =>
  from(...events).map((m, i) => ({ ...m, id: `match-${i}`, createdAt: "2026-12-12T00:00:00.000Z" }));
const byHand = (date: string): MatchRecord => ({
  ...stored(armory(0, { date, rounds: 1 }))[0],
  id: "by-hand",
  source: "manual",
  gemEventId: undefined,
  notes: "Armory at the usual place",
});

/** What comes in by itself of these events. Without `knownSince` it's the first look. */
function look(
  events: GemEvent[],
  here: MatchRecord[],
  { deleted = [], ...memory }: { deleted?: MatchRecord[]; seen?: Seen; knownSince?: string } = {},
) {
  const { matches, waiting, unclear, known } = whatToImport(events.map(offer), here, deleted, memory);
  const { fresh, completions } = planImport(here, matches);
  const ids = (offers: Offer[]) => offers.map((o) => o.id);
  return {
    rounds: fresh.map((m) => m.notes),
    completed: completions.length,
    waiting: ids(waiting),
    known,
    ...(unclear.length > 0 && { unclear: ids(unclear) }),
  };
}
const all = (id: number) => [1, 2, 3].map((round) => `Friday Armory ${id} | Round ${round}`);
const NOTHING_NEW = { rounds: [], completed: 0, waiting: [] as string[] };

const dec4 = armory(4, { date: "2026-12-04" });
const dec11 = armory(11);
const dec18 = armory(18, { date: "2026-12-18" });

test("only what isn't here yet comes in", () => {
  assert.deepEqual(look([dec11], stored(dec11)), { ...NOTHING_NEW, known: 3 });
  assert.deepEqual(look([dec18, dec11], stored(dec11)), { ...NOTHING_NEW, rounds: all(18), known: 3 });
  assert.equal(from(dec18)[0].extensionVersion, "2.6.0 auto", "can be told from imports by hand");
});

test("a player without matches gets the whole history", () => {
  assert.deepEqual(look([dec18, dec11, dec4], []).rounds, [...all(18), ...all(11), ...all(4)]);
});

test("an older event that isn't here waits for the player", () => {
  const first = look([dec18, dec11, dec4], stored(dec11));
  assert.deepEqual(first, { ...NOTHING_NEW, rounds: all(18), waiting: ["4"], known: 3 });
  // Of an event that is here, a round that is missing was taken off
  const [, ...two] = stored(dec4);
  assert.deepEqual(look([dec11, dec4], [...stored(dec11), ...two]), { ...NOTHING_NEW, known: 5 });
});

test("what a store reports late comes in, as the last look didn't find it on GEM", () => {
  const late = (memory: { seen: Seen; knownSince: string }) => look([dec18, dec11, dec4], stored(dec18, dec4), memory);
  const news = { ...NOTHING_NEW, rounds: all(11), known: 6 };
  assert.deepEqual(late({ seen: seen(dec18, dec4), knownSince: "2026-12-05" }), news);
  assert.deepEqual(late({ seen: seen(dec18, dec4), knownSince: "" }), news, "it knew the whole history");
  // It may have been there all along: the last look didn't get that far
  const maybe = late({ seen: seen(dec18), knownSince: "2026-12-12" });
  assert.deepEqual(maybe, { ...NOTHING_NEW, waiting: ["11"], known: 6 });
});

test("a look knows GEM from the day after the oldest event it read, or all of it", () => {
  const offers = [dec18, dec11, dec4].map(offer);
  const all = seen(dec18, dec11, dec4);
  assert.equal(readBackTo(offers, all, false), "2026-12-05", "that day may go on on the next page");
  assert.equal(readBackTo(offers, all, true), "", "there is no next page");
  assert.equal(readBackTo(offers, seen(dec18, dec11), true), "2026-12-12", "only as far as it's remembered");
  assert.equal(readBackTo([], {}, true), "", "a player without events");
  assert.equal(readBackTo([offer(armory(3, { date: "" }))], seen(armory(3, { date: "" })), false), undefined);
});

test("two events on one day, one of them here", () => {
  const evening = armory(12, { name: "Skirmish" });
  const rounds = ["Skirmish | Round 1", "Skirmish | Round 2", "Skirmish | Round 3"];
  assert.deepEqual(look([evening, dec11], stored(dec11)), { ...NOTHING_NEW, rounds, known: 3 });
});

test("an event on a day that was logged by hand waits, as it would be here twice", () => {
  const here = [...stored(dec11), byHand("2026-12-18")];
  const sunday = armory(20, { date: "2026-12-20" });
  assert.deepEqual(look([sunday, dec18, dec11], here), {
    ...NOTHING_NEW,
    rounds: all(20),
    waiting: ["18"],
    known: 3,
  });
});

test("an event can go on for weeks, so it also waits if something was logged by hand after its first day", () => {
  const here = [...stored(dec11), byHand("2026-12-29")];
  const since = { seen: seen(dec11), knownSince: "" };
  assert.deepEqual(look([dec18, dec11], here, since), { ...NOTHING_NEW, waiting: ["18"], known: 3 });
  // What was logged before is another match
  const before = [...stored(dec11), byHand("2026-12-16")];
  assert.deepEqual(look([dec18, dec11], before, since), { ...NOTHING_NEW, rounds: all(18), known: 3 });
});

test("another event of that day that GEM no longer shows may be the same one under a new number", () => {
  const [other] = stored(armory(17, { date: "2026-12-18" }));
  const here = (date: string) => [...stored(dec11), { ...other, id: "other", date }];
  assert.deepEqual(look([dec18, dec11], here("2026-12-18")), { ...NOTHING_NEW, waiting: ["18"], known: 3 });
  assert.deepEqual(look([dec18, dec11], here("2026-12-16")), { ...NOTHING_NEW, rounds: all(18), known: 3 });
});

test("a running event has no day yet, so nothing logged by hand in the last weeks may be the same", () => {
  const today = from(armory(3, { date: "" }))[0].date;
  const running = armory(3, { date: "" });
  const long = armory(1, { date: getDateOffset(today, -60) });
  // Played and logged three days ago, and the store hasn't closed the event
  const here = [...stored(long), byHand(getDateOffset(today, -3))];
  assert.deepEqual(look([running, long], here), { ...NOTHING_NEW, unclear: ["3"], known: 3 });
  // Once it's over the player decides if it's the same day, and otherwise it comes in
  const over = (daysAgo: number) => look([armory(3, { date: getDateOffset(today, -daysAgo) }), long], here);
  assert.deepEqual(over(3), { ...NOTHING_NEW, waiting: ["3"], known: 3 });
  assert.deepEqual(over(0), { ...NOTHING_NEW, rounds: all(3), known: 3 });

  assert.deepEqual(look([running, long], [...stored(long), byHand(getDateOffset(today, -40))]).rounds, all(3));
  // Another event with a number from GEM, further back than the look has read
  const [other] = stored(armory(2, { date: getDateOffset(today, -12) }));
  assert.deepEqual(look([running, long], [...stored(long), { ...other, id: "other" }]).rounds, all(3));
});

test("an old import without GEM's numbers, a day off, isn't added a second time", () => {
  const old = stored(dec18).map((m) => ({ ...m, id: `old-${m.id}`, date: "2026-12-17", gemEventId: undefined }));
  assert.deepEqual(look([dec18, dec11], [...stored(dec11), ...old]), {
    ...NOTHING_NEW,
    waiting: ["18"],
    known: 3,
  });
});

test("an event that is over but has no day waits, as it would be saved under today's date", () => {
  const unclear = { ...dec18, date: "" };
  assert.deepEqual(look([unclear, dec11], stored(dec11)), { ...NOTHING_NEW, waiting: ["18"], known: 3 });
  assert.deepEqual(look([unclear], stored(dec18)), { ...NOTHING_NEW, known: 3 });
});

test("with only matches logged by hand here, the first import is looked over", () => {
  assert.deepEqual(look([dec18, dec11], [byHand("2025-03-02")]), {
    ...NOTHING_NEW,
    waiting: ["18", "11"],
    known: 0,
  });
  // From then on the last look tells what is news
  assert.deepEqual(look([dec18], [byHand("2025-03-02")], { seen: seen(dec11), knownSince: "" }).rounds, all(18));
});

test("somebody else's history has nothing in common with what is here", () => {
  const others = armory(30, { date: "2026-12-19" });
  assert.equal(look([others], stored(dec11)).known, 0);
});

test("a bye or a final in common doesn't make it the player's own history", () => {
  const with1 = (round: object) => armory(11, { matches: [{ ...dec11.matches[0], ...round }] });
  const bye = with1({ opponent: "BYE", opponentGemId: "", result: "bye" });
  const final = with1({ round: 0, roundLabel: "Finals" });
  for (const [event, known] of [
    [dec11, 3],
    [bye, 0],
    [final, 0],
  ] as const) {
    assert.deepEqual(look([event], stored(event)), { ...NOTHING_NEW, known });
  }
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

test("a round logged by hand isn't here twice once GEM has the rest of its event", () => {
  const [one, two] = stored(armory(3, { date: "" }));
  const byForm = byHand(one.date);
  const before = { seen: seen(armory(3, { date: "", rounds: 2 })), knownSince: "" };
  const waits = { ...NOTHING_NEW, waiting: ["3"], known: 2 };
  assert.deepEqual(look([armory(3, { date: "" })], [one, two, byForm], before), waits);
  assert.deepEqual(look([armory(3, { date: "" })], [one, two, byForm]), waits, "also at the first look");
  assert.deepEqual(look([armory(3, { date: "" })], [one, two], before).rounds, ["Friday Armory 3 | Round 3"]);
});

test("an event that is only partly here at the first look waits, unless the rest was played since", () => {
  const [one, two] = stored(dec18);
  assert.deepEqual(look([dec18], [one, two]), { ...NOTHING_NEW, waiting: ["18"], known: 2 });
  // Rounds 1 and 3 came in while it was running. Round 4 is new, round 2 was there and is missing.
  const [first, , third] = stored(armory(3, { date: "" }));
  assert.deepEqual(look([armory(3, { date: "", rounds: 4 })], [first, third]), {
    ...NOTHING_NEW,
    rounds: ["Friday Armory 3 | Round 4"],
    waiting: ["3"],
    known: 2,
  });
});

test("an event that is no longer among the running ones is searched for further back", () => {
  const running = armory(3, { date: "" });
  const memory = seen(running, dec11);
  assert.deepEqual(movedAway(memory, ["11"]), ["3"]);
  assert.deepEqual(movedAway(memory, ["11", "3"]), []);
  const cameIn = (daysAgo: number) =>
    stored(running).map((m) => ({ ...m, date: getDateOffset(getTodayDateStr(), -daysAgo) }));
  assert.equal(searchBackTo(["3"], cameIn(5)), getDateOffset(getTodayDateStr(), -35), "it may have begun long before");
  assert.equal(searchBackTo(["3"], cameIn(70)), "9999", "GEM doesn't have it any more");
  assert.equal(searchBackTo(["3"], stored(dec11)), "9999", "the player took it off");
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
  const before = seen(armory(1));
  assert.ok(isSeen(offer(armory(1)), before));
  assert.ok(!isSeen(offer(armory(2)), before));
  assert.ok(!isSeen(offer(armory(1, { rounds: 4 })), before), "another round");
  assert.ok(!isSeen(offer(armory(1, { date: "2026-12-12" })), before), "its day");
  assert.ok(!isSeen(offer(armory(1, { hero: "Dash, Inventor Extraordinaire" })), before), "its hero");
});

test("an event that was there at the last look brings nothing, and doesn't make its day unclear", () => {
  const evening = armory(12, { name: "Skirmish" });
  assert.deepEqual(look([evening, dec11, dec4], stored(dec11), { seen: seen(dec11, dec4), knownSince: "" }), {
    ...NOTHING_NEW,
    rounds: ["Skirmish | Round 1", "Skirmish | Round 2", "Skirmish | Round 3"],
    known: 3,
  });
});

test("an event that was seen and isn't here stays away, whatever GEM adds to it", () => {
  // A guest has no recycle bin, and a player's is emptied after a month
  const before = { seen: seen(armory(18, { date: "", rounds: 2 }), dec11), knownSince: "" };
  const hero = "Dash, Inventor Extraordinaire";
  for (const event of [armory(18, { date: "" }), dec18, { ...dec18, hero }]) {
    assert.deepEqual(look([event, dec11], stored(dec11), before), { ...NOTHING_NEW, known: 3 });
    assert.deepEqual(look([event, dec11], [], before), { ...NOTHING_NEW, known: 0 }, "all of them were taken off");
  }
});

test("a player who took everything off is no newcomer: the rest waits", () => {
  // Turned off and on again, so there's no `knownSince`
  const again = look([dec18, dec11], [], { seen: seen(dec11) });
  assert.deepEqual(again, { ...NOTHING_NEW, waiting: ["18"], known: 0 });
});

test("a round that was taken off stays away, the next ones come in", () => {
  const [one] = stored(armory(18, { date: "", rounds: 2 }));
  const before = { seen: seen(armory(18, { date: "", rounds: 2 })), knownSince: "" };
  const next = look([dec18], [one], before);
  assert.deepEqual(next, { ...NOTHING_NEW, rounds: ["Friday Armory 18 | Round 3"], completed: 1, known: 1 });
  // Nor does it come back because GEM learned the hero
  const [, two, three] = stored(dec18);
  const later = look([{ ...dec18, hero: "Dash, Inventor Extraordinaire" }], [two, three], { seen: seen(dec18) });
  assert.deepEqual(later, { ...NOTHING_NEW, completed: 2, known: 2 });
});

test("what the player leaves out of an import doesn't come in by itself, and no longer waits", () => {
  const waiting = { "4": "2026-12-04", "11": "2026-12-11", "1": "2026-11-06" };
  const memory = afterReview({ on: true, waiting }, [from(dec18), from(dec11), from(dec4)]);
  assert.deepEqual(memory, { on: true, seen: seen(dec18, dec11, dec4), waiting: { "1": "2026-11-06" } });
  // Only one of the three was saved
  assert.deepEqual(look([dec18, dec11, dec4], stored(dec4), memory), { ...NOTHING_NEW, known: 3 });
  assert.equal(afterReview(memory, [from(armory(1))]).waiting, undefined, "that was the last one");

  const pasted = from(dec18).map((m) => ({ ...m, gemEventId: undefined }));
  assert.deepEqual(afterReview(memory, [pasted, []]), memory, "text without GEM's numbers");
});

test("the newest events are remembered, running ones before all others", () => {
  const day = (i: number) => getDateOffset("2026-12-31", -i);
  const history = Array.from({ length: 110 }, (_, i) => armory(1000 - i, { date: day(i) }));
  const old = { "7": "1,2,3|2026-01-02|Unknown" };
  const kept = remember([...history, armory(500, { date: "" }), armory(0, { gemEventId: "" })].map(offer), old);
  assert.equal(Object.keys(kept).length, 100);
  assert.ok("500" in kept && "1000" in kept && "902" in kept);
  assert.ok(!("901" in kept) && !("7" in kept) && !("" in kept));
  assert.equal(readBackTo(history.map(offer), kept, true), day(97), "from there on all of them");
  assert.deepEqual(remember([offer(armory(8))], old), { ...old, "8": "1,2,3|2026-12-11|Unknown" });
});

test("events without results are nothing to fetch", () => {
  assert.ok(allStored(from(armory(1, { rounds: 0 })), []));
  assert.ok(allStored(from(armory(1)), stored(armory(1))));
  assert.ok(!allStored(from(armory(1)), stored(armory(1, { rounds: 2 }))));
});

test("the second day of an event that comes in round by round starts with round 9", () => {
  const calling = (rounds: number) => stored(armory(9, { name: "Calling Example City", eventType: "Calling", rounds }));
  const inTwoParts = [...calling(10), ...calling(14).slice(10)];
  const [event] = computeEventStats(inTwoParts);
  assert.equal(event.matches.length, 14);
  assert.equal(
    event.matches.findIndex((m) => m.day2),
    8,
  );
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
  assert.ok(due({ on: true, triedAt: ago(10), trouble: "failed" }));
  assert.ok(!due({ on: true, triedAt: ago(0.9), trouble: "signed-out" }));
  assert.ok(due({ on: true, triedAt: ago(1), trouble: "signed-out" }), "they may have signed in by themselves");
  assert.ok(due({ on: true, triedAt: ago(0.1), trouble: "signed-out" }, true));
  assert.ok(!due({ on: true, triedAt: ago(29), trouble: "other-player" }));
  assert.ok(due({ on: true, triedAt: now + 60_000 }), "the clock was set back");
  assert.ok(!due({ on: false, trouble: "signed-out" }, true));
});

test("the home page asks a signed-out player to sign in at GEM, until they put it away", () => {
  const out: GemMemory = { on: true, trouble: "signed-out", checkedAt: 5000 };
  assert.ok(asksForSignIn(out));
  assert.ok(asksForSignIn({ on: true, trouble: "signed-out" }), "no look has worked yet");
  assert.ok(!asksForSignIn({ ...out, on: false }));
  assert.ok(!asksForSignIn({ ...out, trouble: undefined }));
  assert.ok(!asksForSignIn({ ...out, trouble: "no-answer" }));
  // Put away, it stays away as long as no look works
  assert.ok(!asksForSignIn({ ...out, signInLater: 5000 }));
  assert.ok(!asksForSignIn({ on: true, trouble: "signed-out", signInLater: 0 }));
  // Then GEM signs them out once more
  assert.ok(asksForSignIn({ ...out, signInLater: 5000, checkedAt: 9000 }));
});

test("finding out whether a player is signed in by now doesn't show, a look does", () => {
  const shown = (memory: GemMemory, page: number, signingIn = false) =>
    lookOnShow({ ...NOTHING, memory, signingIn, reading: { page, pages: 5 } }) !== null;
  assert.equal(lookOnShow(NOTHING), null);
  assert.ok(shown({ on: true }, 0));
  assert.ok(shown({ on: true, trouble: "no-answer" }, 0));
  assert.ok(!shown({ on: true, trouble: "signed-out" }, 0));
  assert.ok(shown({ on: true, trouble: "signed-out" }, 1), "GEM has answered with a page");
  assert.ok(shown({ on: true, trouble: "signed-out" }, 0, true), "they come back from signing in");
});

test("up to date means: on, no trouble, and looked within a day", () => {
  const now = Date.UTC(2026, 11, 31, 12);
  const is = (memory: GemMemory) => isUpToDate({ ...NOTHING, memory }, now);
  assert.ok(is({ on: true, checkedAt: now - 23 * 3_600_000 }));
  assert.ok(!is({ on: true, checkedAt: now - 25 * 3_600_000 }));
  assert.ok(!is({ on: true, checkedAt: now, trouble: "signed-out" }));
  assert.ok(!is({ on: true, checkedAt: now, waiting: { "4": "2026-12-04" } }), "an event waits for the player");
  assert.ok(!is({ on: false, checkedAt: now }));
  assert.ok(!is({ on: true }));
});

test("matches come by themselves as long as that has worked lately, or is about to", () => {
  const now = Date.UTC(2026, 11, 31, 12);
  const ago = (days: number) => now - days * 24 * 3_600_000;
  const come = (memory: GemMemory, extension: string | null = "2.6.0") =>
    comeByThemselves({ ...NOTHING, extension, memory }, now);
  assert.ok(!come({}), "not asked yet");
  assert.ok(!come({ on: false, checkedAt: now }));
  assert.ok(come({ on: true }), "just turned on");
  assert.ok(come({ on: true, checkedAt: ago(30) }), "back after a month, and the next look is about to start");
  assert.ok(come({ on: true, checkedAt: ago(2) }, null), "the extension hasn't answered yet");
  assert.ok(!come({ on: true, checkedAt: ago(4) }, null), "it's gone");
  assert.ok(come({ on: true, checkedAt: ago(2), trouble: "no-answer" }));
  assert.ok(!come({ on: true, checkedAt: ago(4), trouble: "no-answer" }));
  // The home page asks them to sign in at GEM, until they put that away
  assert.ok(come({ on: true, checkedAt: ago(4), trouble: "signed-out" }));
  assert.ok(!come({ on: true, checkedAt: ago(4), trouble: "signed-out", signInLater: ago(4) }));
});

/** The browser's storage, with or without room */
function storage({ full = false } = {}) {
  const store = new Map<string, string>();
  const room = { full };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (room.full) throw new Error("QuotaExceededError");
        store.set(key, value);
      },
      removeItem: (key: string) => store.delete(key),
    },
  });
  return room;
}

test("a browser without room for it still knows until the page is closed", () => {
  const room = storage();
  keepForGem("wren", () => ({ on: false }));
  room.full = true;
  keepForGem("wren", (memory) => ({ ...memory, on: true }));
  keepForGem("wren", (memory) => ({ ...memory, checkedAt: 5 }));
  assert.deepEqual(memoryOf("wren"), { on: true, checkedAt: 5 });
  room.full = false;
  keepForGem("wren", (memory) => ({ ...memory, checkedAt: 6 }));
  assert.deepEqual(JSON.parse(localStorage.getItem("fab-gem-update:wren")!), { on: true, checkedAt: 6 });
});

test("a guest who moved to an account leaves nothing for the next one", () => {
  storage();
  showGemFor("guest");
  keepForGem("guest", () => ({ on: true, gemId: PLAYER }));
  forgetForGem("guest");
  assert.deepEqual(memoryOf("guest"), {});
  assert.deepEqual(getGemState().memory, {});
});

test("what a guest has decided goes with them to their account", () => {
  storage();
  const decided = { seen: { "1": "guest" }, waiting: { "2": "2026-12-04" } };
  keepForGem("guest", () => ({ on: true, gemId: PLAYER, knownSince: "", checkedAt: 5, ...decided }));
  passToAccount("wren");
  assert.deepEqual(memoryOf("wren"), { on: true, ...decided });
  // What the account has decided itself counts more
  keepForGem("robin", () => ({ on: false, seen: { "1": "own", "3": "own" } }));
  passToAccount("robin");
  assert.deepEqual(memoryOf("robin"), { on: false, ...decided, seen: { "1": "own", "3": "own" } });

  keepForGem("guest", () => ({ on: true }));
  passToAccount("sam");
  assert.deepEqual(memoryOf("sam"), {}, "no look yet, so nothing is decided");
});

test("news nobody puts away is gone after two days", () => {
  storage();
  const hours = (n: number) => Date.now() - n * 3_600_000;
  keepForGem("wren", () => ({ on: true, news: { ids: ["a"], at: hours(47), achievements: [] } }));
  showGemFor("wren");
  assert.deepEqual(getGemState().memory.news?.ids, ["a"]);
  keepForGem("wren", (memory) => ({ ...memory, news: { ...memory.news!, at: hours(49) } }));
  showGemFor("wren");
  assert.deepEqual(getGemState().memory, { on: true });
});
