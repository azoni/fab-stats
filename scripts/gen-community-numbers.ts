/**
 * Writes src/lib/generated/community-numbers.json: what the community's matches say
 * about each hero, as of today. See src/lib/community-numbers.ts for what it's for.
 * In December and January also wrapped-ranks.json, what the years in the Wrapped packs are
 * compared with, for packs that don't get the current comparison in time.
 *
 * Runs before every build and reads only what a signed-out visitor may read. When that
 * fails or looks incomplete, the last file stays and the build goes on: old numbers with
 * their date are better than none, and a release never waits for them.
 *
 *   npx tsx scripts/gen-community-numbers.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { getHeroByName } from "../src/lib/heroes";
import { computeMetaStats, computeTop8HeroMeta } from "../src/lib/meta-stats";
import { aggregateCommunityHeroMatchups } from "../src/lib/hero-matchup-data";
import {
  MATCHUP_SNAPSHOT_VERSION,
  fromMatchupRow,
  trustedMatchup,
  type MatchupManifest,
  type MatchupRow,
} from "../src/lib/matchup-snapshot-format";
import type { CommunityNumbers, CommunityOverview, HeroMatchup, HeroTally } from "../src/lib/community-numbers";
import { getWrappedSeason } from "../src/lib/wrapped";
import type { WrappedRanks } from "../src/lib/wrapped-cards";
import { GameFormat, type HeroMatchupDoc, type LeaderboardEntry } from "../src/types";

const FILE = "src/lib/generated/community-numbers.json";
const RANKS_FILE = "src/lib/generated/wrapped-ranks.json";
const RECENT_DAYS = 90;
/** Smaller matchups would only make the file larger: pages list them from 20 on. */
const MIN_MATCHUP = 10;
const FORMATS = Object.values(GameFormat).filter((f) => f !== GameFormat.Other);

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const ROOT = `projects/${PROJECT}/databases/(default)/documents`;

type Value = Record<string, unknown>;
interface Doc {
  name: string;
  fields?: Record<string, Value>;
}

function plain(value: Value): unknown {
  if ("integerValue" in value) return Number(value.integerValue);
  if ("arrayValue" in value) return ((value.arrayValue as { values?: Value[] }).values ?? []).map(plain);
  if ("mapValue" in value) return plainFields((value.mapValue as { fields?: Record<string, Value> }).fields);
  return Object.values(value)[0];
}
const plainFields = (fields: Record<string, Value> = {}) =>
  Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, plain(v)]));

async function ask(path: string, body?: object): Promise<unknown> {
  const res = await fetch(`https://firestore.googleapis.com/v1/${ROOT}${path}?key=${KEY}`, {
    ...(body && { method: "POST", body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${path.slice(0, 40)} answered ${res.status}`);
  return res.json();
}

const read = async (id: string) => plainFields(((await ask(`/community/${id}`)) as Doc).fields);

/** All documents of a query, page by page, between two document names. */
async function readAll(collectionId: string, query: object, from?: string, to?: string): Promise<Doc[]> {
  const at = (id: string) => ({ values: [{ referenceValue: `${ROOT}/${collectionId}/${id}` }] });
  const docs: Doc[] = [];
  for (let last = ""; ; ) {
    const page = (
      (await ask(":runQuery", {
        structuredQuery: {
          from: [{ collectionId }],
          orderBy: [{ field: { fieldPath: "__name__" } }],
          limit: 300,
          ...query,
          ...(last ? { startAt: { ...at(last), before: false } } : from && { startAt: { ...at(from), before: true } }),
          ...(to && { endAt: { ...at(to), before: true } }),
        },
      })) as { document?: Doc }[]
    ).flatMap((row) => row.document ?? []);
    docs.push(...page);
    if (page.length < 300) return docs;
    last = page[page.length - 1].name.split("/").pop()!;
  }
}

/** The ranking entries of players whom guests may see, without who they are. */
async function readEntries(): Promise<LeaderboardEntry[]> {
  const is = (fieldPath: string, booleanValue: boolean) => ({
    fieldFilter: { field: { fieldPath }, op: "EQUAL", value: { booleanValue } },
  });
  const query = {
    where: { compositeFilter: { op: "AND", filters: [is("isPublic", true), is("hideFromGuests", false)] } },
    select: {
      fields: ["heroBreakdownDetailed", "heroBreakdown", "totalMatches", "totalWins", "top8Heroes"].map(
        (fieldPath) => ({ fieldPath }),
      ),
    },
  };
  // In parallel, split by the first character of the document name.
  const cuts = [undefined, "A", "N", "a", "n", undefined];
  const parts = await Promise.all(cuts.slice(1).map((to, i) => readAll("leaderboard", query, cuts[i], to)));
  return parts.flat().map((doc, i) => ({ ...plainFields(doc.fields), userId: `${i}` }) as unknown as LeaderboardEntry);
}

/** All community matchups: the ready-made totals, and the month that's still running. */
async function readMatchups(): Promise<HeroMatchupDoc[]> {
  const manifest = (await read("_matchups")) as unknown as MatchupManifest;
  if (manifest.v !== MATCHUP_SNAPSHOT_VERSION) throw new Error("the matchup totals have another version");
  const [live, ...shards] = await Promise.all([
    readAll("heroMatchups", {
      where: {
        fieldFilter: { field: { fieldPath: "month" }, op: "GREATER_THAN", value: { stringValue: manifest.through } },
      },
      orderBy: [{ field: { fieldPath: "month" } }, { field: { fieldPath: "__name__" } }],
      limit: 20_000,
    }),
    ...Array.from({ length: manifest.parts.all }, (_, i) => read(`_matchups_all_${i}`)),
  ]);
  return [
    ...shards.flatMap((shard) =>
      (JSON.parse(shard.data as string) as MatchupRow[]).map((row) => fromMatchupRow(row, "all")),
    ),
    ...live.map((doc) => trustedMatchup(plainFields(doc.fields) as unknown as HeroMatchupDoc)),
  ];
}

const round = (n: number, digits: number) => Number(n.toFixed(digits));

export function countCommunity(
  entries: LeaderboardEntry[],
  matchupDocs: HeroMatchupDoc[],
  site: CommunityNumbers["site"],
  now: Date,
): CommunityNumbers {
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  const recentSince = day(-RECENT_DAYS);
  const heroes = new Map<string, CommunityNumbers["heroes"][number]>();
  const of = (hero: string) => {
    if (!heroes.has(hero)) heroes.set(hero, { hero, allTime: {}, recent: {}, top8s: 0, eventWins: 0, matchups: {} });
    return heroes.get(hero)!;
  };

  const withHeroes = entries.filter((e) =>
    [...(e.heroBreakdownDetailed ?? []), ...(e.heroBreakdown ?? [])].some((h) => getHeroByName(h.hero)),
  );
  const count = (period: "allTime" | "recent") => {
    const overviews: Record<string, CommunityOverview> = {};
    for (const format of [undefined, ...FORMATS]) {
      // Tomorrow as the end: dates can be a time zone ahead, and mistyped years don't count.
      const range = period === "recent" ? ([recentSince, day(1)] as const) : [];
      const { overview, heroStats } = computeMetaStats(withHeroes, format, undefined, ...range);
      // Not overview.totalMatches: for older entries that counts matches without a hero too.
      const matches = heroStats.reduce((sum, h) => sum + h.totalMatches, 0);
      if (matches === 0) continue;
      overviews[format ?? "all"] = {
        matches,
        players: overview.totalPlayers,
        heroes: overview.totalHeroes,
        events: overview.totalEvents,
        winRate: round((heroStats.reduce((sum, h) => sum + h.totalWins, 0) / matches) * 100, 1),
      };
      for (const h of heroStats) {
        if (h.totalMatches === 0) continue;
        const tally: HeroTally = {
          matches: h.totalMatches,
          wins: h.totalWins,
          players: h.playerCount,
          share: round(h.metaShare, 2),
        };
        of(h.hero)[period][format ?? "all"] = tally;
      }
    }
    return overviews;
  };
  const allTime = count("allTime");
  const recent = count("recent");

  for (const t of computeTop8HeroMeta(entries)) Object.assign(of(t.hero), { top8s: t.count, eventWins: t.champions });

  for (const format of [undefined, ...FORMATS]) {
    for (const cell of aggregateCommunityHeroMatchups(matchupDocs, format)) {
      const { hero1, hero2, hero1Wins, hero2Wins, draws, total } = cell;
      if (hero1 === hero2 || total < MIN_MATCHUP) continue;
      const add = (hero: string, matchup: HeroMatchup) => {
        const row = heroes.get(hero);
        if (row) (row.matchups[format ?? "all"] ??= []).push(matchup);
      };
      add(hero1, [hero2, hero1Wins, hero2Wins, draws]);
      add(hero2, [hero1, hero2Wins, hero1Wins, draws]);
    }
  }
  for (const hero of heroes.values())
    for (const list of Object.values(hero.matchups)) list.sort((a, b) => a[0].localeCompare(b[0], "en"));

  return {
    asOf: day(0),
    recentSince,
    site,
    allTime,
    recent,
    heroes: [...heroes.values()].sort((a, b) => a.hero.localeCompare(b.hero, "en")),
  };
}

/** Why these numbers can't be right, or null. Totals only grow, apart from a few deleted accounts. */
export function doubt(next: CommunityNumbers, last: CommunityNumbers | null): string | null {
  const { matches = 0, players = 0 } = next.allTime.all ?? {};
  if (!matches || !players || !next.heroes.some((h) => h.matchups.all?.length)) return "something is missing";
  if (last && matches < last.allTime.all.matches * 0.9) return `${matches} matches, ${last.allTime.all.matches} before`;
  if (last && players < last.allTime.all.players * 0.9) return `${players} players, ${last.allTime.all.players} before`;
  return null;
}

/** `netlify/functions/wrapped-ranks.mts` keeps it up to date. */
async function storeRanks() {
  const season = getWrappedSeason();
  if (!season) return;
  try {
    const { data } = await read(`_wrapped_${season}`);
    const ranks = JSON.parse(String(data)) as WrappedRanks;
    writeFileSync(RANKS_FILE, `${JSON.stringify(ranks)}\n`);
    console.log(`[community-numbers] The ${season} of ${ranks.players} players is what the packs compare with`);
  } catch (err) {
    console.warn(`[community-numbers] Kept the comparison in the packs: ${err instanceof Error ? err.message : err}`);
  }
}

async function main() {
  const last = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as CommunityNumbers) : null;
  try {
    if (!PROJECT || !KEY) throw new Error("the Firebase settings are missing");
    const [entries, matchups, totals] = await Promise.all([readEntries(), readMatchups(), read("_totals")]);
    const site = { matches: Number(totals.matches), players: Number(totals.players) };
    const next = countCommunity(entries, matchups, site, new Date());
    const problem = doubt(next, last);
    if (problem) throw new Error(problem);
    writeFileSync(FILE, `${JSON.stringify(next)}\n`);
    console.log(`[community-numbers] ${next.asOf}: ${next.allTime.all.matches} matches, ${next.heroes.length} heroes`);
  } catch (err) {
    if (!last) throw err;
    console.warn(`[community-numbers] Kept the numbers of ${last.asOf}: ${err instanceof Error ? err.message : err}`);
  }
  await storeRanks();
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("scripts/gen-community-numbers.ts")) void main();
