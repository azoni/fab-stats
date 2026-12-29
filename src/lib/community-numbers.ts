// What the community's matches say about each hero, as of the last build. The file
// behind it is written by scripts/gen-community-numbers.ts and holds totals per hero
// only: no player, no opponent, no ID.
//
// The pages made from it (/heroes, /meta/<format>, llms.txt, the text on the home and
// Meta pages) are finished HTML. AI assistants and part of the search engines don't run
// JavaScript, so numbers that only arrive from Firestore don't exist for them.
//
// For server components and scripts. A client component that imports it puts the whole
// file into the browser's bundle: hand the few numbers it needs over as props.
import numbers from "./generated/community-numbers.json";
import { allHeroes, getHeroByName, isLivingLegendHero } from "./heroes";
import type { HomeNumbers } from "@/components/home/LoggedOutHome";
import type { HeroInfo } from "@/types";

/** What was counted for a hero: in one format or all of them, in one period. */
export interface HeroTally {
  matches: number;
  wins: number;
  players: number;
  /** Share of all times a player brought a hero to an event, in percent. */
  share: number;
}

/** All heroes together, from matches with a known hero. */
export interface CommunityOverview {
  matches: number;
  players: number;
  heroes: number;
  events: number;
  /** In percent. Above 50, because people who keep track of their matches win more. */
  winRate: number;
}

/** [opponent hero, wins, losses, draws] */
export type HeroMatchup = [opponent: string, wins: number, losses: number, draws: number];

export interface HeroNumbers {
  hero: string;
  /** Per format, and "all". */
  allTime: Record<string, HeroTally>;
  recent: Record<string, HeroTally>;
  /** Playoff finishes that players logged, and how many of them were event wins. */
  top8s: number;
  eventWins: number;
  /** Per format, and "all". Each match counts once for both heroes, so 50% is even. */
  matchups: Record<string, HeroMatchup[]>;
}

export interface CommunityNumbers {
  /** The day they were counted, YYYY-MM-DD (UTC). */
  asOf: string;
  /** First day of the recent window. */
  recentSince: string;
  /** Matches and players of the whole site, private ones included. */
  site: { matches: number; players: number };
  /** Per format, and "all". */
  allTime: Record<string, CommunityOverview>;
  recent: Record<string, CommunityOverview>;
  heroes: HeroNumbers[];
}

export const communityNumbers = numbers as unknown as CommunityNumbers;

/** Days in the recent window. */
export const RECENT_DAYS = (Date.parse(communityNumbers.asOf) - Date.parse(communityNumbers.recentSince)) / 86_400_000;
/** A hero page with fewer matches says too little to be offered to search engines. */
export const MIN_HERO_MATCHES = 100;
/** Below this a win rate isn't shown in a ranking. */
export const MIN_RATE_MATCHES = 30;
/** Below this a matchup isn't listed. */
export const MIN_MATCHUP_MATCHES = 20;
/** Below this a matchup isn't called a hero's best or hardest. */
const MIN_NAMED_MATCHUP = 50;

/** Formats with enough recent matches for a page of their own, at /meta/<slug>. */
export const FORMAT_PAGES = [
  { slug: "classic-constructed", format: "Classic Constructed" },
  { slug: "silver-age", format: "Silver Age" },
] as const;

export interface HeroPage {
  hero: HeroInfo;
  /** Missing for a hero nobody has logged a match with yet. */
  numbers?: HeroNumbers;
}

const byName = new Map(communityNumbers.heroes.map((n) => [n.hero, n]));

/** All heroes, most played first. Each has a page, at heroHref(). */
export const heroPages: HeroPage[] = allHeroes
  .map((hero) => ({ hero, numbers: byName.get(hero.name) }))
  .sort((a, b) => heroMatches(b) - heroMatches(a));

export function heroMatches(page: HeroPage): number {
  return page.numbers?.allTime.all?.matches ?? 0;
}

export const heroPageBySlug = (slug: string) => heroPages.find((p) => p.hero.cardIdentifier === slug);

/** The part of a hero's name before the comma. */
export const shortName = (name: string) => name.split(",")[0];

export const winRate = (t: Pick<HeroTally, "wins" | "matches">) => (t.matches > 0 ? (t.wins / t.matches) * 100 : 0);

export const percent = (n: number) => `${n.toFixed(1)}%`;

export const matchupTotal = ([, wins, losses, draws]: HeroMatchup) => wins + losses + draws;

export const matchupRate = (m: HeroMatchup) => (m[1] / matchupTotal(m)) * 100;

/** The matchups with enough matches, best first. */
export function rankedMatchups(list: HeroMatchup[] | undefined): HeroMatchup[] {
  return (list ?? [])
    .filter((m) => matchupTotal(m) >= MIN_MATCHUP_MATCHES)
    .sort((a, b) => matchupRate(b) - matchupRate(a) || matchupTotal(b) - matchupTotal(a));
}

/** The formats with a record like this, most matches first. */
export const formatsOf = (record: Record<string, HeroTally> | undefined): [string, HeroTally][] =>
  Object.entries(record ?? {})
    .filter(([format]) => format !== "all")
    .sort((a, b) => b[1].matches - a[1].matches);

const isLegal = (hero: string, format: string) => !!getHeroByName(hero)?.legalFormats.includes(format);

export interface NamedMatchups {
  format: string;
  best: HeroMatchup;
  hardest: HeroMatchup;
  /** Matchups against heroes that are no longer legal were left out. */
  legalOnly: boolean;
}

/** A hero's best and hardest matchup, in the most played format with enough matches to name them.
 *  A hero that people can still bring is compared with the heroes they can still meet. */
export function namedMatchups(n: HeroNumbers): NamedMatchups | null {
  for (const [format] of formatsOf(n.allTime)) {
    const all = rankedMatchups(n.matchups[format]).filter((m) => matchupTotal(m) >= MIN_NAMED_MATCHUP);
    const list = isLegal(n.hero, format) ? all.filter(([opponent]) => isLegal(opponent, format)) : all;
    if (list.length >= 3)
      return { format, best: list[0], hardest: list[list.length - 1], legalOnly: list.length < all.length };
  }
  return null;
}

/** The heroes of a format in the recent window, most played first. */
export function recentHeroes(format: string): { name: string; tally: HeroTally }[] {
  return communityNumbers.heroes
    .flatMap((n) => (n.recent[format] ? [{ name: n.hero, tally: n.recent[format] }] : []))
    .sort((a, b) => b.tally.share - a.tally.share || b.tally.matches - a.tally.matches);
}

/** The same without the heroes that nobody can bring any more, because they reached Living Legend. */
export const legalHeroes = (format: string) => recentHeroes(format).filter((h) => isLegal(h.name, format));

/** The pairs that met most often in a format, seen from the hero that won more. Only heroes
 *  people can bring now: legal, and played lately (the card data doesn't know who is benched). */
export function largestMatchups(format: string, count: number): { hero: string; matchup: HeroMatchup }[] {
  const current = new Set(
    legalHeroes(format)
      .filter((h) => h.tally.matches >= MIN_RATE_MATCHES)
      .map((h) => h.name),
  );
  return communityNumbers.heroes
    .flatMap(({ hero, matchups }) => (matchups[format] ?? []).map((matchup) => ({ hero, matchup })))
    .filter(({ hero, matchup: [opponent] }) => current.has(hero) && current.has(opponent))
    .filter(({ hero, matchup: [opponent, wins, losses] }) => wins > losses || (wins === losses && hero < opponent))
    .sort((a, b) => matchupTotal(b.matchup) - matchupTotal(a.matchup))
    .slice(0, count);
}

/** "December 28, 2026" */
export function longDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const matchCount = (n: number) => count(n, "match", "matches");
export const playerCount = (n: number) => count(n, "player", "players");

/** A hero's numbers in sentences. Each one still holds when somebody quotes it alone. */
export function heroSentences({ hero, numbers: n }: HeroPage): string[] {
  const { name } = hero;
  const type = [hero.classes.join(" and "), "hero"].filter(Boolean).join(" ");
  const intro =
    `${name} is ${hero.young ? "a young" : "an adult"} ${type} in Flesh and Blood.` +
    (!hero.young && isLivingLegendHero(name)
      ? ` ${shortName(name)} has reached Living Legend and is no longer legal in Classic Constructed.`
      : "");
  const all = n?.allTime.all;
  if (!n || !all) return [intro, `Nobody has logged a match with ${name} on FaB Stats yet.`];

  const logged = `${playerCount(all.players)} on FaB Stats ${all.players === 1 ? "has" : "have"} logged ${matchCount(all.matches)} with ${name}`;
  const sentences = [
    intro,
    `As of ${longDate(communityNumbers.asOf)}, ${logged}` +
      (all.matches >= MIN_RATE_MATCHES
        ? ` and won ${percent(winRate(all))} of them. The average of all heroes is ${percent(communityNumbers.allTime.all.winRate)}.`
        : ", too few for a win rate."),
  ];

  const [format, tally] = formatsOf(n.recent)[0] ?? [];
  if (format && tally && tally.matches >= MIN_RATE_MATCHES)
    sentences.push(
      `In the last ${RECENT_DAYS} days, ${percent(tally.share)} of the heroes brought to ${format} events were ${name}: ` +
        `${matchCount(tally.matches)} by ${playerCount(tally.players)}, ${percent(winRate(tally))} of them won.`,
    );
  else
    sentences.push(
      `In the last ${RECENT_DAYS} days, players logged ${tally ? `only ${matchCount(n.recent.all.matches)}` : "no match"} with ${name}.`,
    );

  const named = namedMatchups(n);
  const against = (m: HeroMatchup) => `${m[0]} (${percent(matchupRate(m))} won in ${matchCount(matchupTotal(m))})`;
  if (named)
    sentences.push(
      (named.legalOnly ? "Among the heroes that are still legal, the" : "The") +
        ` best ${named.format} matchup of ${name} is ${against(named.best)}, the hardest ${against(named.hardest)}.`,
    );
  return sentences;
}

/** A format's recent numbers in sentences. */
export function formatSentences(format: string): string[] {
  const o = communityNumbers.recent[format];
  const heroes = legalHeroes(format);
  // Heroes leave Classic Constructed only: an adult hero in Silver Age was logged by mistake.
  const gone = recentHeroes(format)
    .filter((h) => format === "Classic Constructed" && h.tally.matches >= MIN_RATE_MATCHES)
    .filter((h) => isLivingLegendHero(h.name) && !getHeroByName(h.name)?.young)
    .map((h) => h.name);
  const legal = gone.length > 0 ? "heroes that are still legal" : "";
  const share = (h: (typeof heroes)[number]) => `${h.name} (${percent(h.tally.share)})`;
  const [first, ...next] = heroes.slice(0, 4);
  const rated = heroes
    .filter((h) => h.tally.matches >= MIN_HERO_MATCHES)
    .sort((a, b) => winRate(b.tally) - winRate(a.tally));
  const rate = (h: (typeof heroes)[number]) =>
    `${h.name} (${percent(winRate(h.tally))} in ${matchCount(h.tally.matches)})`;
  return [
    `In the ${RECENT_DAYS} days up to ${longDate(communityNumbers.asOf)}, ${playerCount(o.players)} on FaB Stats logged ` +
      `${matchCount(o.matches)} of ${format} with ${o.heroes} heroes at ${o.events.toLocaleString("en-US")} events.`,
    `Most played ${legal || "heroes"}: ${share(first)}, ahead of ${listOf(next.map(share))}.`,
    `Highest win rates (${legal && `${legal}, `}at least ${MIN_HERO_MATCHES} matches): ${listOf(rated.slice(0, 3).map(rate))}. ` +
      `The average is ${percent(o.winRate)}.`,
    ...(gone.length > 0 ? [`Played in these days, but no longer legal in ${format}: ${gone.join("; ")}.`] : []),
  ];
}

/** "a, b and c" */
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** What the home page shows until the current numbers are there: the same heroes, as of the build. */
export const homeNumbers: HomeNumbers = {
  communityMeta: {
    overview: {
      totalPlayers: communityNumbers.allTime.all.players,
      totalMatches: communityNumbers.allTime.all.matches,
      totalHeroes: communityNumbers.allTime.all.heroes,
      totalEvents: communityNumbers.allTime.all.events,
    },
    heroStats: heroPages
      .flatMap(({ hero, numbers: n }) =>
        n && !isLivingLegendHero(hero.name)
          ? [{ hero: hero.name, metaShare: n.allTime.all.share, avgWinRate: winRate(n.allTime.all) }]
          : [],
      )
      .sort((a, b) => b.metaShare - a.metaShare)
      .slice(0, 6),
  },
  communityCounts: { userCount: communityNumbers.site.players, matchCount: communityNumbers.site.matches },
};
