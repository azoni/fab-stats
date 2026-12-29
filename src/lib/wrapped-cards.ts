/**
 * What the cards of the Wrapped pack say: a player's year as up to eight cards and one cold foil.
 * Only names, numbers and texts; `components/wrapped/pack` draws them.
 */
import { localDate } from "./constants";
import { getHeroByName, resolveHeroName } from "./heroes";
import type { WrappedStats } from "./wrapped";

export type Rarity = "Rare" | "Super Rare" | "Majestic" | "Legendary" | "Fabled";

export type RankedStat =
  | "matches"
  | "events"
  | "opponents"
  | "heroes"
  | "stores"
  | "streak"
  | "winRate"
  | "top8s"
  | "finals"
  | "titles";

/** What all players' years look like next to each other: `scripts/gen-wrapped-ranks.ts` counts it.
 *  The values that 1%, 2%, ... 99% of the players stay within, or larger steps where there are fewer. */
export interface WrappedRanks {
  year: number;
  /** The day it was counted */
  day: string;
  players: number;
  stats: Record<RankedStat, number[]>;
  /** Matches with one hero, among the players of that hero */
  heroes: Record<string, number[]>;
}

/** A win rate says little about a handful of matches. */
export const MIN_RANKED_WIN_RATE_MATCHES = 30;

export interface WrappedCard {
  id: "grind" | "hero" | "bench" | "calendar" | "streak" | "rival" | "home" | "cut" | "year";
  name: string;
  /** What a real card says at its foot */
  type: string;
  number?: string;
  unit?: string;
  /** Rules text, one line each. **Keywords** are bold. */
  text: string[];
  flavor?: string;
  rarity?: Rarity;
  /** Matches in each of the twelve months */
  months?: number[];
  /** Heroes shown as small portraits */
  portraits?: string[];
  /** The hero whose portrait is the art. Without one, it's the painting that belongs to the card. */
  hero?: string;
  /** The three numbers and the ribbon of the year card */
  columns?: { value: string; label: string }[];
  ribbon?: string;
  /** Why the player is what the year card calls them. Said beside the card. */
  because?: string;
}

/** The years that were counted */
const COUNTED: Record<string, () => Promise<{ default: WrappedRanks }>> = {
  "2026": () => import("./generated/wrapped-2026.json"),
};

/** Null for a year that wasn't counted, or if it doesn't load: then its cards have no rarity. */
export async function loadWrappedRanks(year: string): Promise<WrappedRanks | null> {
  return (await COUNTED[year]?.().catch(() => null))?.default ?? null;
}

const HAVE_A_RANK_FROM = 50;

/** How many percent of the players have less than this. */
export function aheadOf(values: number[] | undefined, value: number): number {
  if (!values?.length) return 0;
  return Math.round((values.filter((v) => v < value).length / (values.length + 1)) * 100);
}

export function rarityOf(percent: number): Rarity | undefined {
  if (percent >= 98) return "Fabled";
  if (percent >= 90) return "Legendary";
  if (percent >= 75) return "Majestic";
  return percent >= HAVE_A_RANK_FROM ? "Super Rare" : undefined;
}

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const day = (date: string) => localDate(date).toLocaleDateString("en-US", { month: "long", day: "numeric" });

/** "March 7 to 21", "March 7 to April 2", or only "March 7" */
function span(from: string, to: string): string {
  if (from === to) return day(from);
  const end = from.slice(0, 7) === to.slice(0, 7) ? String(localDate(to).getDate()) : day(to);
  return `${day(from)} to ${end}`;
}

const MONTHS = "January February March April May June July August September October November December".split(" ");

/** "Fang, Dracai of Blades" is Fang to everybody. */
const firstName = (hero: string) => hero.split(",")[0];

/** Young and grown up, a character is on two cards, and both in one pack need more than the first name. */
function nameBeside(main: string, hero: string): string {
  const [first, other] = [hero, main].map((name) => name.split(/[ ,]/)[0]);
  if (first !== other) return firstName(hero);
  return getHeroByName(hero)?.young ? `Young ${first}` : hero;
}

const classOf = (hero: string | undefined) => {
  if (!hero) return "";
  const info = getHeroByName(resolveHeroName(hero) || hero);
  return info?.classes.filter((c) => c !== "Generic").join(" ") ?? "";
};

/** What kind of player this year shows. Every one of them is something to be, and each says why. */
export function getPlayerType(stats: WrappedStats, firstYear = false): { name: string; because: string } {
  const { top8, titles } = stats.playoffAppearances;
  const { totalMatches, mostPlayedHero, homeVenue } = stats;
  const share = (n = 0) => (totalMatches > 0 ? n / totalMatches : 0);
  if (titles >= 2) return { name: "Champion", because: `You won ${count(titles, "event")}.` };
  if (firstYear) return { name: "Rookie", because: "This was your first year of matches in GEM." };
  if (top8 >= 3) return { name: "Contender", because: `You made ${count(top8, "Top 8")}.` };
  if (totalMatches >= 20 && share(mostPlayedHero?.matches) >= 0.8)
    return {
      name: "Loyalist",
      because: `You played ${firstName(mostPlayedHero!.name)} in ${Math.round(share(mostPlayedHero!.matches) * 100)}% of your matches.`,
    };
  if (totalMatches >= 200)
    return { name: "Grinder", because: `You played ${count(totalMatches, "match", "matches")}.` };
  if (stats.heroesPlayed >= 8)
    return { name: "Brewer", because: `You played ${count(stats.heroesPlayed, "hero", "heroes")}.` };
  if (stats.stores >= 6) return { name: "Wanderer", because: `You played at ${count(stats.stores, "store")}.` };
  if (totalMatches >= 15 && share(homeVenue?.matches) >= 0.7)
    return {
      name: "Regular",
      because: `You played ${Math.round(share(homeVenue!.matches) * 100)}% of your matches at one store.`,
    };
  if (stats.bigEventShare >= 0.6)
    return {
      name: "Competitor",
      because: `${Math.round(stats.bigEventShare * 100)}% of your matches were at bigger events.`,
    };
  return { name: "Adventurer", because: "A bit of everything: that's the best way to play." };
}

/** What the player is furthest ahead with. Between things that are equally rare, the proudest one. */
function bestRank(stats: WrappedStats, ranks: WrappedRanks, showWinRate: boolean) {
  const { top8, finals, titles } = stats.playoffAppearances;
  const wins = showWinRate && stats.totalMatches >= MIN_RANKED_WIN_RATE_MATCHES;
  const all: [stat: RankedStat, value: number, line: string, proud: number][] = [
    ["titles", titles, "More event wins", 5],
    ["finals", finals, "More finals", 4],
    ["top8s", top8, "More Top 8s", 4],
    ["winRate", wins ? stats.record.winRate : 0, "A better win rate", 3],
    ["streak", stats.longestWinStreak, "A longer win streak", 2],
    ["matches", stats.totalMatches, "More matches", 1],
    ["events", stats.totalEvents, "More events", 0],
    ["opponents", stats.opponents, "More opponents", 0],
    ["heroes", stats.heroesPlayed, "More heroes", 0],
    ["stores", stats.stores, "More stores", 0],
  ];
  const ranked = all.map(([stat, value, line, proud]) => ({ percent: aheadOf(ranks.stats[stat], value), line, proud }));
  const rarest = Math.max(...ranked.map((r) => r.percent));
  return ranked
    .filter((r) => r.percent >= HAVE_A_RANK_FROM && rarityOf(r.percent) === rarityOf(rarest))
    .sort((a, b) => b.percent + b.proud - (a.percent + a.proud))[0];
}

/** "Warrior Contender" */
const withClass = (hero: string | undefined, what: string) => `${classOf(hero)} ${what}`.trim();

/** The cards in the order they come out of the pack. A year leaves out what it doesn't have. */
export function buildWrappedCards(
  stats: WrappedStats,
  {
    year,
    playerName,
    ranks,
    firstYear,
    showWinRate = true,
  }: {
    year: string;
    playerName?: string;
    /** Missing for years that weren't counted: then nothing is rare or compared */
    ranks?: WrappedRanks | null;
    /** The player's first matches ever were in this year */
    firstYear?: boolean;
    showWinRate?: boolean;
  },
): WrappedCard[] {
  const cards: WrappedCard[] = [];
  const { totalMatches, totalEvents, mostPlayedHero: main, rival, homeVenue: home, dateRange } = stats;
  const { top8, finals, titles } = stats.playoffAppearances;

  /** The line under the text and the rarity, from the same number */
  const rank = (values: number[] | undefined, value: number, line: (percent: number) => string, otherwise?: string) => {
    const percent = aheadOf(values, value);
    return percent >= HAVE_A_RANK_FROM ? { flavor: line(percent), rarity: rarityOf(percent) } : { flavor: otherwise };
  };
  const than = (what: string) => (percent: number) => `${what} than ${percent}% of players on FaB Stats.`;

  cards.push({
    id: "grind",
    name: "The Grind",
    type: "Season",
    number: totalMatches.toLocaleString("en-US"),
    unit: totalMatches === 1 ? "Match" : "Matches",
    text: [
      stats.daysPlayed > totalEvents
        ? `${count(totalEvents, "event")} on ${count(stats.daysPlayed, "day")}.`
        : `${count(totalEvents, "event")}.`,
    ],
    ...rank(ranks?.stats.matches, totalMatches, than("More matches"), `${span(dateRange.first, dateRange.last)}.`),
  });

  if (main) {
    const share = Math.round((main.matches / totalMatches) * 100);
    const wins = stats.heroes[0]?.wins ?? 0;
    cards.push({
      id: "hero",
      name: main.name,
      type: withClass(main.name, "Hero"),
      hero: main.name,
      number: main.matches.toLocaleString("en-US"),
      unit: main.matches === 1 ? "Match" : "Matches",
      text: [
        share >= 95 ? "Always at your side." : `${share}% of your year.`,
        wins === 0
          ? "The wins will come."
          : wins === 1
            ? "You won one of them."
            : `You won ${wins.toLocaleString("en-US")} of them.`,
      ],
      ...rank(
        ranks?.heroes[main.name],
        main.matches,
        (percent) => `More than ${percent}% of the players who picked this hero.`,
        "The hero you kept coming back to.",
      ),
    });
  }

  const others = stats.heroes.slice(1);
  if (main && others.length > 0) {
    const next = nameBeside(main.name, others[0].name);
    cards.push({
      id: "bench",
      name: "The Bench",
      type: "Inventory",
      portraits: others.slice(0, 5).map((h) => h.name),
      text: [
        others.length === 1
          ? `${next} got a turn, too: ${count(others[0].matches, "match", "matches")}.`
          : `${others.length} more heroes got their turn. ${next} came closest, with ${count(others[0].matches, "match", "matches")}.`,
      ],
      ...rank(ranks?.stats.heroes, stats.heroesPlayed, than("More heroes")),
    });
  }

  const months = stats.monthlyData.map((m) => m.matches);
  const active = months.filter(Boolean).length;
  if (active >= 2) {
    const most = Math.max(...months);
    cards.push({
      id: "calendar",
      name: "The Calendar",
      type: "Season",
      months,
      text: [`${MONTHS[months.indexOf(most)]} was your month: ${count(most, "match", "matches")}.`],
      flavor: active === 12 ? "You played in every single month." : `You played in ${active} of 12 months.`,
    });
  }

  const { longestWinStreak: streak, winStreakDates: dates } = stats;
  if (streak >= 3 && dates) {
    cards.push({
      id: "streak",
      name: "On Fire",
      type: "Attack Action",
      number: String(streak),
      unit: "Wins in a row",
      text: [`${dates.from === dates.to ? "All on " : ""}${span(dates.from, dates.to)}.`, "**Go again**"],
      ...rank(ranks?.stats.streak, streak, than("A longer streak")),
    });
  }

  if (rival) {
    const draws = rival.matches - rival.wins - rival.losses;
    const now =
      rival.wins > rival.losses
        ? "and you're ahead"
        : rival.wins < rival.losses
          ? "and they're ahead. For now"
          : "and it's a tie";
    cards.push({
      id: "rival",
      name: "The Rival",
      type: "Clash",
      number: draws > 0 ? `${rival.wins}–${rival.losses}–${draws}` : `${rival.wins}–${rival.losses}`,
      unit: `against ${rival.name}`,
      text: [`You met ${rival.matches} times, ${now}.`],
      flavor: "This card stays with you. It's never on a picture you share.",
    });
  }

  if (home && home.matches >= 3) {
    cards.push({
      id: "home",
      name: "Home Ground",
      type: "Landmark",
      number: home.matches.toLocaleString("en-US"),
      unit: "Matches",
      text: [stats.stores > 1 ? `at **${home.name}**, more than anywhere else.` : `at **${home.name}**. Your place.`],
      ...rank(
        ranks?.stats.stores,
        stats.stores,
        (percent) => `${stats.stores} stores in one year: more than ${percent}% of players on FaB Stats.`,
        stats.stores > 1 ? `You played at ${stats.stores} different stores.` : "They know your name there.",
      ),
    });
  }

  if (top8 > 0) {
    const reached = finals > titles ? count(finals, "final") : "";
    cards.push({
      id: "cut",
      name: "The Top Cut",
      type: "Trophy",
      number: String(top8),
      unit: top8 === 1 ? "Top 8" : "Top 8s",
      text: [
        titles > 0
          ? `${[reached, count(titles, "event win")].filter(Boolean).join(" and ")}.`
          : reached
            ? `${reached}. So close.`
            : "You made the cut.",
      ],
      ...rank(ranks?.stats.top8s, top8, than("More Top 8s")),
    });
  }

  const best = ranks ? bestRank(stats, ranks, showWinRate) : undefined;
  const player = getPlayerType(stats, firstYear);
  // Not the wins: beside the matches they would tell the win rate all the same
  const instead: [number, string] = stats.opponents > 0 ? [stats.opponents, "Opponent"] : [stats.daysPlayed, "Day"];
  const lines = [
    titles > 0 && count(titles, "event win"),
    top8 > 0 && count(top8, "Top 8"),
    streak >= 3 && `${streak} wins in a row`,
    showWinRate && stats.opponents > 0 && count(stats.opponents, "opponent"),
    stats.heroesPlayed > 1 && count(stats.heroesPlayed, "hero", "heroes"),
    stats.stores > 1 && count(stats.stores, "store"),
  ].filter((line) => typeof line === "string");
  cards.push({
    id: "year",
    name: playerName || "My Year",
    type: withClass(main?.name, player.name),
    because: player.because,
    hero: main?.name,
    number: year,
    columns: [
      { value: totalMatches.toLocaleString("en-US"), label: totalMatches === 1 ? "Match" : "Matches" },
      { value: totalEvents.toLocaleString("en-US"), label: totalEvents === 1 ? "Event" : "Events" },
      showWinRate
        ? { value: `${Math.round(stats.record.winRate)}%`, label: "Won" }
        : { value: instead[0].toLocaleString("en-US"), label: instead[0] === 1 ? instead[1] : `${instead[1]}s` },
    ],
    ribbon: main?.name,
    text: [lines.slice(0, 3).join(", ")],
    flavor: best ? than(best.line)(best.percent) : `${span(dateRange.first, dateRange.last)}.`,
    rarity: best ? rarityOf(best.percent) : ranks ? "Rare" : undefined,
  });
  return cards;
}

/** The card in words, for screen readers. */
export function describeCard(card: WrappedCard): string {
  const parts = [
    `${card.name}: ${[card.number, card.unit].filter(Boolean).join(" ")}`.replace(/: $/, ""),
    card.columns?.map((c) => `${c.value} ${c.label}`).join(", "),
    ...card.text.map((t) => t.replaceAll("**", "")),
    card.flavor,
    card.rarity && `Rarity: ${card.rarity}`,
    card.id === "year" && card.type,
  ];
  return (
    parts
      .filter((p): p is string => !!p)
      // "58 Matches at Your Store."
      .map((p, i, all) => (/[.!?]$/.test(p) || /^[a-z]/.test(all[i + 1] ?? "") ? p : `${p}.`))
      .join(" ")
  );
}
