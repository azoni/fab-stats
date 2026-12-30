/**
 * What the cards of the Wrapped pack say, and how rare they are.
 * Run with `tsx scripts/wrapped-cards.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GameFormat, MatchResult, type MatchRecord } from "@/types";
import { computeWrappedStats, isFirstYear, type WrappedStats } from "@/lib/wrapped";
import {
  aheadOf,
  buildWrappedCards,
  describeCard,
  getPlayerType,
  isFoil,
  loadWrappedRanks,
  rarityOf,
  type WrappedCard,
  type WrappedRanks,
} from "@/lib/wrapped-cards";
import counted from "@/lib/generated/wrapped-ranks.json";
import { numbersOf, rankYears } from "@/lib/wrapped-ranks";

const { Win, Loss, Draw, Bye } = MatchResult;

let id = 0;
function match(date: string, result: MatchResult, fields: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: String(++id),
    date,
    heroPlayed: "Dorinthea Ironsong",
    opponentHero: "Aurora",
    opponentName: `Opponent ${id}`,
    result,
    format: GameFormat.ClassicConstructed,
    eventType: "Armory",
    venue: "Example Games",
    notes: `Armory Event | Round ${(id % 4) + 1}`,
    source: "extension",
    createdAt: "2026-11-02T12:00:00.000Z",
    ...fields,
  };
}
const many = (count: number, date: string, result: MatchResult, fields: Partial<MatchRecord> = {}) =>
  Array.from({ length: count }, () => match(date, result, fields));

/** A year in numbers, for the parts that don't need matches */
const stats = (fields: Partial<WrappedStats> = {}): WrappedStats => ({
  ...computeWrappedStats([...many(6, "2026-03-07", Win), ...many(4, "2026-06-02", Loss)]),
  ...fields,
});
const finishes = (top8: number, finals = 0, titles = 0) => ({ top8, top4: finals, finals, titles });

/** Every value from 1 to 99 is one percent. */
const percents = Array.from({ length: 99 }, (_, i) => i + 1);
const never = Array.from({ length: 99 }, () => 1_000_000);
const ranks = (fields: Partial<WrappedRanks["stats"]> = {}, heroes: WrappedRanks["heroes"] = {}): WrappedRanks => ({
  year: 2026,
  day: "2026-12-29",
  players: 1000,
  stats: {
    matches: never,
    events: never,
    opponents: never,
    heroes: never,
    stores: never,
    streak: never,
    winRate: never,
    top8s: never,
    finals: never,
    titles: never,
    finish: never,
    ...fields,
  },
  heroes,
});

const cardsOf = (s: WrappedStats, options: Partial<Parameters<typeof buildWrappedCards>[1]> = {}) =>
  buildWrappedCards(s, { year: "2026", playerName: "Sample", ...options });
const find = (cards: WrappedCard[], what: WrappedCard["id"]) => cards.find((c) => c.id === what);

test("a rank counts the players with less, whatever the steps are", () => {
  assert.equal(aheadOf(percents, 1), 0);
  assert.equal(aheadOf(percents, 80), 79);
  assert.equal(aheadOf(percents, 5000), 99);
  assert.equal(aheadOf([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38], 20), 45);
  // Half of the players have no Top 8: one is more than that half, none is more than nobody
  const top8s = percents.map((p) => (p <= 50 ? 0 : 1));
  assert.equal(aheadOf(top8s, 1), 50);
  assert.equal(aheadOf(top8s, 0), 0);
  assert.equal(aheadOf(undefined, 12), 0);
});

test("the rarities go from Super Rare to Fabled", () => {
  assert.deepEqual([49, 50, 75, 90, 98].map(rarityOf), [undefined, "Super Rare", "Majestic", "Legendary", "Fabled"]);
});

test("the comparison that comes with the site has every number the cards ask for", async () => {
  assert.ok(counted.year >= 2026);
  assert.ok(counted.players > 1000);
  for (const [stat, values] of Object.entries(counted.stats)) {
    assert.equal(values.length, 99, stat);
    assert.deepEqual(
      values,
      [...values].sort((a, b) => a - b),
      stat,
    );
  }
  assert.ok(Object.values(counted.heroes).every((v) => v.length === 49 || v.length === 19));
  assert.equal(await loadWrappedRanks("2019"), null);
});

test("counting the years of all players keeps nothing but sorted numbers", () => {
  const players = Array.from({ length: 200 }, (_, i) =>
    stats({
      totalMatches: i + 1,
      record: { wins: 0, losses: 0, draws: 0, winRate: i / 2 },
      heroes: [
        { name: "Dorinthea Ironsong", matches: i + 1, wins: 0 },
        ...(i < 30
          ? [{ name: "Fang", matches: i + 1, wins: 0 }]
          : i < 40
            ? [{ name: "Kano", matches: 3, wins: 1 }]
            : []),
      ],
    }),
  );
  const counted = rankYears(2026, "2026-12-29", players.map(numbersOf));
  assert.equal(counted.players, 200);
  assert.equal(counted.stats.matches.length, 99);
  // 100 of the 200 have less than 101. The steps round down, so no card claims more than is true.
  assert.equal(aheadOf(counted.stats.matches, 101), 49);
  // Win rates only of players with 30 matches or more
  assert.equal(counted.stats.winRate[0], 15);
  assert.deepEqual(Object.keys(counted.heroes), ["Dorinthea Ironsong", "Fang"]);
  assert.deepEqual([counted.heroes["Dorinthea Ironsong"].length, counted.heroes.Fang.length], [49, 19]);
});

test("everybody is somebody, and the reason fits", () => {
  const type = (fields: Partial<WrappedStats>, first = false) => getPlayerType(stats(fields), first).name;
  const plain = {
    mostPlayedHero: { name: "Fang", matches: 5, winRate: 50 },
    homeVenue: null,
    stores: 1,
    bigEventShare: 0,
    playoffAppearances: finishes(0),
    heroesPlayed: 3,
    totalMatches: 20,
  };
  assert.equal(type(plain), "Adventurer");
  assert.equal(type({ ...plain, playoffAppearances: finishes(2, 2, 2) }, true), "Champion");
  assert.equal(type(plain, true), "Rookie");
  assert.equal(type({ ...plain, playoffAppearances: finishes(3) }), "Contender");
  assert.equal(type({ ...plain, mostPlayedHero: { name: "Fang", matches: 16, winRate: 50 } }), "Loyalist");
  assert.equal(type({ ...plain, totalMatches: 200 }), "Grinder");
  assert.equal(type({ ...plain, heroesPlayed: 8 }), "Brewer");
  assert.equal(type({ ...plain, stores: 6 }), "Wanderer");
  assert.equal(type({ ...plain, homeVenue: { name: "Example Games", matches: 14, winRate: 50 } }), "Regular");
  assert.equal(type({ ...plain, bigEventShare: 0.6 }), "Competitor");
  assert.match(
    getPlayerType(stats({ ...plain, mostPlayedHero: { name: "Fang, Dracai of Blades", matches: 20, winRate: 50 } }))
      .because,
    /^You played Fang in 100% of your matches\.$/,
  );
});

test("the first year is the one without older matches", () => {
  const matches = [match("2026-01-01", Win), match("2026-05-01", Loss)];
  assert.equal(isFirstYear(matches, "2026"), true);
  assert.equal(isFirstYear([...matches, match("2025-12-31", Win)], "2026"), false);
  assert.equal(isFirstYear([], "2026"), false);
});

test("a full year gives a card for everything in it, the foil at the end", () => {
  const rival = { opponentName: "Sample Rival", opponentGemId: "1" };
  const year = [
    ...many(4, "2026-03-07", Win, { venue: "Riverside Games" }),
    ...many(2, "2026-03-21", Win, rival),
    ...many(1, "2026-03-22", Loss, rival),
    ...many(5, "2026-06-02", Loss, { heroPlayed: "Fang, Dracai of Blades" }),
    match("2026-06-05", Win, { eventType: "Skirmish", notes: "Skirmish Example Town | Top 8" }),
  ];
  const cards = cardsOf(computeWrappedStats(year));
  assert.deepEqual(
    cards.map((c) => c.id),
    ["grind", "hero", "bench", "calendar", "streak", "rival", "home", "cut", "year"],
  );
  assert.deepEqual(find(cards, "grind"), {
    id: "grind",
    name: "The Grind",
    number: "13",
    text: "13 matches at 5 events.",
    flavor: "March 7 to June 5.",
  });
  assert.equal(find(cards, "hero")?.text, "8 matches, 62% of your year. You won 7.");
  assert.equal(find(cards, "bench")?.text, "Fang got a turn, too: 5 matches.");
  assert.deepEqual(find(cards, "calendar")?.months, [0, 0, 7, 0, 0, 6, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(
    [find(cards, "streak")?.number, find(cards, "streak")?.text],
    ["6", "6 wins in a row, March 7 to 21. Go again."],
  );
  assert.deepEqual(
    [find(cards, "rival")?.number, find(cards, "rival")?.text],
    ["2–1", "You met Sample Rival 3 times, and you're ahead."],
  );
  assert.equal(find(cards, "home")?.text, "9 matches at Example Games, more than anywhere else.");
  assert.deepEqual([find(cards, "cut")?.number, find(cards, "cut")?.text], ["1", "1 Top 8 and 1 event win."]);
  const last = cards.at(-1)!;
  assert.deepEqual([last.name, last.number, last.hero], ["Sample", "2026", "Dorinthea Ironsong"]);
  assert.deepEqual(last.columns, [
    { value: "13", label: "Matches" },
    { value: "5", label: "Events" },
    { value: "54%", label: "Won" },
  ]);
});

test("a small year leaves out what it doesn't have", () => {
  const cards = cardsOf(
    computeWrappedStats(many(5, "2026-05-01", Loss, { heroPlayed: "Unknown", venue: "", notes: "" })),
    { playerName: undefined },
  );
  assert.deepEqual(
    cards.map((c) => c.id),
    ["grind", "year"],
  );
  assert.deepEqual([cards[1].name, cards[1].hero], ["My Year", undefined]);
  assert.equal(cards[1].type, "Adventurer");
  assert.ok(cards.every((c) => !c.rarity));
});

test("no opponent and no store on the card that's made for posting", () => {
  const cards = cardsOf(
    computeWrappedStats(many(9, "2026-05-01", Win, { opponentName: "Sample Rival", venue: "Riverside Games" })),
    { ranks: ranks({ matches: percents }) },
  );
  assert.ok(find(cards, "rival") && find(cards, "home"));
  const words = JSON.stringify(cards.at(-1));
  assert.doesNotMatch(words, /Sample Rival|Riverside/);
});

test("the year card shows the best rank, and a win rate only if the player wants that", () => {
  const s = stats({ totalMatches: 80, longestWinStreak: 60, record: { wins: 60, losses: 20, draws: 0, winRate: 92 } });
  const all = ranks({ matches: percents, streak: percents, winRate: percents });
  const year = (options: Parameters<typeof cardsOf>[1]) => cardsOf(s, options).at(-1)!;
  assert.deepEqual(
    [year({ ranks: all }).rarity, year({ ranks: all }).flavor],
    ["Legendary", "A better win rate than 91% of players on FaB Stats."],
  );
  const hidden = year({ ranks: all, showWinRate: false });
  assert.deepEqual([hidden.rarity, hidden.flavor], ["Majestic", "More matches than 79% of players on FaB Stats."]);
  // The wins would tell it too
  assert.deepEqual(hidden.columns?.[2], { value: "10", label: "Opponents" });
  assert.doesNotMatch(JSON.stringify(hidden), /60|92/);
  const nameless = cardsOf(stats({ opponents: 0 }), { showWinRate: false }).at(-1)!;
  assert.deepEqual(nameless.columns?.[2], { value: "2", label: "Days" });
  // Nothing to be ahead with still is a card of a counted year
  assert.equal(year({ ranks: ranks() }).rarity, "Rare");
  assert.equal(year({ ranks: null }).rarity, undefined);
});

test("of two things that are equally rare, the prouder one counts", () => {
  const s = stats({ totalMatches: 78, longestWinStreak: 78 });
  const year = cardsOf(s, { ranks: ranks({ matches: percents, streak: percents }) }).at(-1)!;
  assert.equal(year.flavor, "A longer win streak than 77% of players on FaB Stats.");
});

test("byes and draws don't end up in a streak or a record", () => {
  const s = computeWrappedStats([
    match("2026-02-01", Win),
    match("2026-02-01", Bye),
    match("2026-02-02", Win),
    match("2026-02-03", Win),
    match("2026-02-04", Draw),
    match("2026-02-05", Win),
  ]);
  assert.equal(s.longestWinStreak, 3);
  assert.deepEqual(s.winStreakDates, { from: "2026-02-01", to: "2026-02-03" });
  assert.equal(s.daysPlayed, 5);
  const tied = cardsOf(
    computeWrappedStats(
      [Win, Loss, Draw, Draw, Draw].map((r) => match("2026-02-05", r, { opponentName: "Sample Rival" })),
    ),
  );
  assert.deepEqual(
    [find(tied, "rival")?.number, find(tied, "rival")?.text],
    ["1–1–3", "You met Sample Rival 5 times, and it's a tie."],
  );
});

test("the finishes of a year make one sentence", () => {
  const text = (...finish: Parameters<typeof finishes>) =>
    find(cardsOf(stats({ playoffAppearances: finishes(...finish) })), "cut")?.text;
  assert.equal(text(0), undefined);
  assert.equal(text(4), "4 Top 8s. You made the cut.");
  assert.equal(text(4, 1), "4 Top 8s and 1 final. So close.");
  assert.equal(text(4, 1, 1), "4 Top 8s and 1 event win.");
  assert.equal(text(4, 3, 2), "4 Top 8s, 3 finals and 2 event wins.");
});

const at = (eventType: string, event: string, ...results: MatchResult[]) => {
  const last = results.length - 1;
  return results.map((result, i) =>
    match("2026-06-05", result, { eventType, notes: `${event} | ${i === last ? "Playoff" : `Round ${i + 1}`}` }),
  );
};

test("a big result has a foil of its own and stands on the one for sharing", () => {
  const year = [...many(6, "2026-03-07", Win), ...at("The Calling", "CALLING: ROTTERDAM 2026", Win, Win, Loss, Loss)];
  const cards = cardsOf(computeWrappedStats(year), { ranks: ranks({ finish: percents.map((p) => p * 0.32) }) });
  const big = find(cards, "big")!;
  assert.deepEqual(
    [big.name, big.number, big.text, big.hero],
    ["Calling Rotterdam", "Top 8", "Among the last eight: 2–2 with Dorinthea\u00a0Ironsong.", "Dorinthea Ironsong"],
  );
  assert.deepEqual([big.flavor, big.rarity], ["A bigger result than 93% of players on FaB Stats.", "Legendary"]);
  assert.equal(find(cards, "cut"), undefined, "the only Top 8 of the year has its card already");
  assert.deepEqual(cards.map((c) => c.id).slice(-2), ["big", "year"]);
  assert.deepEqual(cards.filter(isFoil).length, 2);

  const last = cards.at(-1)!;
  assert.deepEqual([last.type, last.because], ["Warrior Contender", "You made Top 8 at Calling Rotterdam."]);
  assert.equal(last.flavor, "Top 8 at Calling Rotterdam");
  assert.equal(last.honor, big.honor);
});

test("a win at a big event makes a champion, and the next best result is named, too", () => {
  const year = [
    ...many(6, "2026-03-07", Win),
    ...at("ProQuest", "ProQuest Example Town", Win, Win, Win),
    ...at("Battle Hardened", "Battle Hardened: Atlanta", Win, Win, Loss),
  ];
  const cards = cardsOf(computeWrappedStats(year));
  // The Top 8 of a Battle Hardened counts for more than the win
  assert.deepEqual(
    [find(cards, "big")?.name, find(cards, "big")?.text],
    ["Battle Hardened Atlanta", "Among the last eight: 2–1 with Dorinthea\u00a0Ironsong. And you won a ProQuest."],
  );
  assert.equal(find(cards, "cut")?.text, "2 Top 8s and 1 event win.");

  const won = cardsOf(computeWrappedStats(year.slice(0, 9))).at(-1)!;
  assert.deepEqual([won.type, won.flavor], ["Warrior Champion", "Won a ProQuest"]);
  // No store on the picture that's shared
  assert.doesNotMatch(describeCard(won), /Example Town/);
});

test("a card reads well aloud", () => {
  const cards = cardsOf(stats({ totalMatches: 80, homeVenue: null }), { ranks: ranks({ matches: percents }) });
  assert.equal(
    describeCard(cards[0]),
    "The Grind. 80 matches at 2 events. More matches than 79% of players on FaB Stats. Rarity: Majestic.",
  );
  assert.equal(
    describeCard(cards.at(-1)!),
    "Sample: 2026. Warrior Adventurer. 80 Matches, 2 Events, 60% Won. More matches than 79% of players on FaB Stats. Rarity: Majestic.",
  );
  const rival = { name: "Sample Rival", matches: 4, wins: 1, losses: 3 };
  assert.match(
    describeCard(find(cardsOf(stats({ rival })), "rival")!),
    /^The Rival: 1–3\. You met Sample Rival 4 times, and they're ahead\. For now\. /,
  );
});
