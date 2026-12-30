/**
 * What the cards of the Wrapped pack say: a player's year as up to ten cards. The last one is a cold
 * foil, and so is the biggest result, for those who have one (`big-finishes.ts`).
 * Only names, numbers and texts; `components/wrapped/pack` draws them.
 */
import { finishLine, finishSentence, recordOf, RESULT_LABEL, type BigFinish } from "./big-finishes";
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
  | "titles"
  /** How much the best result counts: `finishScore()` */
  | "finish";

/** What all players' years look like next to each other: `wrapped-ranks.ts` works it out.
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
  id: "grind" | "hero" | "bench" | "calendar" | "streak" | "rival" | "home" | "cut" | "big" | "year";
  name: string;
  /** The large one in the painting */
  number?: string;
  /** What it means */
  text?: string;
  flavor?: string;
  rarity?: Rarity;
  /** Matches in each of the twelve months */
  months?: number[];
  /** Heroes who share the painting */
  portraits?: string[];
  /** The hero whose portrait is the painting. Without one, it's the one that belongs to the card. */
  hero?: string;
  /** The biggest result of the year. It has a card of its own, a foil in the colors of the event,
   *  and the year card names it in gold. */
  honor?: BigFinish;

  // Only on the year card

  /** What kind of player it is */
  type?: string;
  /** And why. Said beside the card. */
  because?: string;
  /** The three numbers */
  columns?: { value: string; label: string }[];
}

/** The two cards printed on cold foil: the biggest result, and the year itself */
export const isFoil = ({ id }: Pick<WrappedCard, "id">) => id === "big" || id === "year";

/** Years before this one were never counted. */
const FIRST_COUNTED = "2026";
/** How long a pack waits for the current comparison */
const PATIENCE_MS = 2000;

async function findRanks(year: string): Promise<WrappedRanks | null> {
  if (year < FIRST_COUNTED) return null;
  const nothing = () => null;
  const live = import("./wrapped-live").then((m) => m.readLiveRanks(year)).catch(nothing);
  // From the day the site was built
  const stored = import("./generated/wrapped-ranks.json").then((m): WrappedRanks => m.default, nothing);
  const late = new Promise<null>((resolve) => setTimeout(resolve, PATIENCE_MS, null));
  const found = (await Promise.race([live, late])) ?? (await stored);
  return found?.year === Number(year) ? found : null;
}

const asked = new Map<string, Promise<WrappedRanks | null>>();

/** What a year is compared with, the same for as long as the page is open. Null for a year that
 *  wasn't counted, or if it doesn't load: then its cards have no rarity. */
export function loadWrappedRanks(year: string): Promise<WrappedRanks | null> {
  const ranks = asked.get(year) ?? findRanks(year);
  asked.set(year, ranks);
  return ranks;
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

export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const day = (date: string) => localDate(date).toLocaleDateString("en-US", { month: "long", day: "numeric" });

/** "March 7 to 21", "March 7 to April 2", or only "March 7" */
export function span(from: string, to: string): string {
  if (from === to) return day(from);
  const end = from.slice(0, 7) === to.slice(0, 7) ? String(localDate(to).getDate()) : day(to);
  return `${day(from)} to ${end}`;
}

export const MONTHS = "January February March April May June July August September October November December".split(
  " ",
);

/** "Fang, Dracai of Blades" is Fang to everybody. */
const firstName = (hero: string) => hero.split(",")[0];

/** A name stays on one line. */
const together = (name: string) => name.replaceAll(" ", "\u00a0");

/** Young and grown up, a character is on two cards, and both in one pack need more than the first name. */
function nameBeside(main: string, hero: string): string {
  const [first, other] = [hero, main].map((name) => name.split(/[ ,]/)[0]);
  if (first !== other) return together(firstName(hero));
  return getHeroByName(hero)?.young ? together(`Young ${first}`) : hero;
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
  const [big] = stats.bigFinishes;
  const share = (n = 0) => (totalMatches > 0 ? n / totalMatches : 0);
  if (big?.result === "champion") return { name: "Champion", because: finishSentence(big) };
  if (titles >= 2) return { name: "Champion", because: `You won ${count(titles, "event")}.` };
  if (big) return { name: "Contender", because: finishSentence(big) };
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
    ["finish", stats.bigFinishes[0]?.score ?? 0, "A bigger result", 6],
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

const HOW_FAR: Record<BigFinish["result"], string> = {
  champion: "The last one standing",
  finalist: "One win short of the title",
  top4: "Among the last four",
  top8: "Among the last eight",
  day2: "Still in it on day two",
};

/** "Among the last eight: 11–4 with Fai. And Top 8 at Battle Hardened Atlanta." */
function tellResults([best, ...others]: BigFinish[]): string {
  const next = others[0];
  return [
    `${HOW_FAR[best.result]}: ${recordOf(best)}${best.hero ? ` with ${together(firstName(best.hero))}` : ""}.`,
    others.length > 1
      ? `And ${others.length} more big results.`
      : next && (next.result === "champion" ? `And you ${finishLine(next).replace("Won", "won")}.` : `And ${finishLine(next)}.`),
  ]
    .filter(Boolean)
    .join(" ");
}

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
  const { bigFinishes } = stats;
  const [big] = bigFinishes;

  /** The line under the text and the rarity, from the same number */
  const rank = (values: number[] | undefined, value: number, line: (percent: number) => string, otherwise?: string) => {
    const percent = aheadOf(values, value);
    return percent >= HAVE_A_RANK_FROM ? { flavor: line(percent), rarity: rarityOf(percent) } : { flavor: otherwise };
  };
  const than = (what: string) => (percent: number) => `${what} than ${percent}% of players on FaB Stats.`;

  const matches = (n: number) => count(n, "match", "matches");

  cards.push({
    id: "grind",
    name: "The Grind",
    number: totalMatches.toLocaleString("en-US"),
    text: `${matches(totalMatches)} at ${count(totalEvents, "event")}${stats.daysPlayed > totalEvents ? ` on ${count(stats.daysPlayed, "day")}` : ""}.`,
    ...rank(ranks?.stats.matches, totalMatches, than("More matches"), `${span(dateRange.first, dateRange.last)}.`),
  });

  if (main) {
    const share = Math.round((main.matches / totalMatches) * 100);
    const wins = stats.heroes[0]?.wins ?? 0;
    cards.push({
      id: "hero",
      name: main.name,
      hero: main.name,
      number: main.matches.toLocaleString("en-US"),
      text: [
        `${matches(main.matches)}, ${share >= 95 ? "always at your side" : `${share}% of your year`}.`,
        wins === 0 ? "The wins will come." : `You won ${wins === 1 ? "one" : wins.toLocaleString("en-US")}.`,
      ].join(" "),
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
      portraits: others.slice(0, 5).map((h) => h.name),
      text:
        others.length === 1
          ? `${next} got a turn, too: ${matches(others[0].matches)}.`
          : `${others.length} more heroes got their turn. ${next} came closest, with ${matches(others[0].matches)}.`,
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
      months,
      text: `${MONTHS[months.indexOf(most)]} was your month: ${matches(most)}.`,
      flavor: active === 12 ? "You played in every single month." : `You played in ${active} of 12 months.`,
    });
  }

  const { longestWinStreak: streak, winStreakDates: dates } = stats;
  if (streak >= 3 && dates) {
    cards.push({
      id: "streak",
      name: "On Fire",
      number: String(streak),
      text: `${streak} wins in a row, ${dates.from === dates.to ? "all on " : ""}${span(dates.from, dates.to)}. Go again.`,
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
      number: draws > 0 ? `${rival.wins}–${rival.losses}–${draws}` : `${rival.wins}–${rival.losses}`,
      text: `You met ${rival.name} ${rival.matches} times, ${now}.`,
      flavor: "This card stays with you. It's never on a picture you share.",
    });
  }

  if (home && home.matches >= 3) {
    cards.push({
      id: "home",
      name: "Home Ground",
      number: home.matches.toLocaleString("en-US"),
      text: `${matches(home.matches)} at ${home.name}${stats.stores > 1 ? ", more than anywhere else." : ". Your place."}`,
      ...rank(
        ranks?.stats.stores,
        stats.stores,
        (percent) => `${stats.stores} stores in one year: more than ${percent}% of players on FaB Stats.`,
        stats.stores > 1 ? `You played at ${stats.stores} different stores.` : "They know your name there.",
      ),
    });
  }

  // The only one of the year may be the big one, and that has its own card
  if (top8 > 1 || (top8 === 1 && (!big || big.result === "day2"))) {
    const reached = [count(top8, "Top 8")];
    if (finals > titles) reached.push(count(finals, "final"));
    if (titles > 0) reached.push(count(titles, "event win"));
    cards.push({
      id: "cut",
      name: "The Top Cut",
      number: String(top8),
      text: [
        `${reached.join(", ").replace(/, (?=[^,]*$)/, " and ")}.`,
        ...(titles > 0 ? [] : [finals > 0 ? "So close." : "You made the cut."]),
      ].join(" "),
      ...rank(ranks?.stats.top8s, top8, than("More Top 8s")),
    });
  }

  if (big) {
    cards.push({
      id: "big",
      name: big.event,
      number: RESULT_LABEL[big.result],
      hero: big.hero,
      honor: big,
      text: tellResults(bigFinishes),
      ...rank(ranks?.stats.finish, big.score, than("A bigger result"), `${day(big.date)}.`),
    });
  }

  const best = ranks ? bestRank(stats, ranks, showWinRate) : undefined;
  const player = getPlayerType(stats, firstYear);
  // Not the wins: beside the matches they would tell the win rate all the same
  const instead: [number, string] = stats.opponents > 0 ? [stats.opponents, "Opponent"] : [stats.daysPlayed, "Day"];
  cards.push({
    id: "year",
    name: playerName || "My Year",
    type: `${classOf(main?.name)} ${player.name}`.trim(),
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
    honor: big,
    flavor: big
      ? finishLine(big)
      : best
        ? than(best.line)(best.percent)
        : `${span(dateRange.first, dateRange.last)}.`,
    rarity: best ? rarityOf(best.percent) : ranks ? "Rare" : undefined,
  });
  return cards;
}

/** The card in words, for screen readers. */
export function describeCard({ name, number, text, columns, flavor, rarity, type }: WrappedCard): string {
  return [
    // Most texts repeat the number
    number && !text?.includes(number) ? `${name}: ${number}` : name,
    type,
    columns?.map((c) => `${c.value} ${c.label}`).join(", "),
    text,
    flavor,
    rarity && `Rarity: ${rarity}`,
  ]
    .filter((part) => !!part)
    .map((part) => (/[.!?]$/.test(part!) ? part : `${part}.`))
    .join(" ");
}
