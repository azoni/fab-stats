/** Run with `tsx scripts/community-numbers.test.ts`; no Firebase or browser required. */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { test } from "node:test";
import sitemap from "@/app/sitemap";
import { GET as llmsTxt } from "@/app/llms.txt/route";
import {
  FORMAT_PAGES,
  communityNumbers,
  formatSentences,
  heroPageBySlug,
  heroPages,
  heroSentences,
  largestMatchups,
  legalHeroes,
  namedMatchups,
  recentHeroes,
  type CommunityNumbers,
} from "@/lib/community-numbers";
import { getHeroByName, heroHref } from "@/lib/heroes";
import { GameFormat, type HeroMatchupDoc, type LeaderboardEntry } from "@/types";
import { renderFormat, renderHero, renderMeta } from "../netlify/functions/lib/number-cards";
import { countCommunity, doubt } from "./gen-community-numbers";

const FANG = "Fang, Dracai of Blades";
const LEVIA = "Levia, Shadowborn Abomination";
const NOW = new Date("2026-12-29T10:00:00Z");

function player(...rows: [hero: string, date: string, wins: number, matches: number][]): LeaderboardEntry {
  return {
    userId: `${Math.random()}`,
    username: "somebody",
    heroBreakdownDetailed: rows.map(([hero, date, wins, matches]) => {
      return { hero, format: "Classic Constructed", eventType: "Armory", matches, wins, dates: [date] };
    }),
  } as unknown as LeaderboardEntry;
}

const entries = [
  player([FANG, "2026-12-20", 3, 4], [LEVIA, "2025-05-01", 1, 4]),
  player([FANG, "2026-06-01", 2, 4], ["Nobody, Not a Hero", "2026-12-20", 4, 4]),
];
const tally = { hero1Wins: 12, hero2Wins: 7, draws: 1, total: 20 };
const matchups: HeroMatchupDoc[] = [
  { hero1: FANG, hero2: LEVIA, month: "2026-12", ...tally, byFormat: { "Classic Constructed": tally }, updatedAt: "" },
];
const counted = countCommunity(entries, matchups, { matches: 99, players: 9 }, NOW);

test("only matches with a known hero count, per format and for the last 90 days", () => {
  assert.equal(counted.asOf, "2026-12-29");
  assert.equal(counted.recentSince, "2026-09-30");
  assert.deepEqual(
    counted.heroes.map((h) => h.hero),
    [FANG, LEVIA],
  );
  const [fang, levia] = counted.heroes;
  // One of the three times that a hero was brought to an event in all was Levia
  assert.deepEqual(fang.allTime.all, { matches: 8, wins: 5, players: 2, share: 66.67 });
  assert.deepEqual(fang.allTime["Classic Constructed"], fang.allTime.all);
  assert.deepEqual(fang.recent["Classic Constructed"], { matches: 4, wins: 3, players: 1, share: 100 });
  assert.deepEqual(levia.recent, {});
  const { matches, players, heroes, winRate } = counted.allTime.all;
  assert.deepEqual({ matches, players, heroes, winRate }, { matches: 12, players: 2, heroes: 2, winRate: 50 });
});

test("a matchup is listed for both heroes, each from its own side", () => {
  const [fang, levia] = counted.heroes;
  assert.deepEqual(fang.matchups["Classic Constructed"], [[LEVIA, 12, 7, 1]]);
  assert.deepEqual(levia.matchups.all, [[FANG, 7, 12, 1]]);
});

test("numbers that can't be right don't replace the last ones", () => {
  const less = (key: "matches" | "players") => {
    const copy: CommunityNumbers = structuredClone(communityNumbers);
    copy.allTime.all[key] *= 0.8;
    return copy;
  };
  assert.equal(doubt(communityNumbers, null), null);
  assert.equal(doubt(communityNumbers, communityNumbers), null);
  assert.ok(doubt(less("matches"), communityNumbers));
  assert.ok(doubt(less("players"), communityNumbers));
  assert.ok(doubt({ ...communityNumbers, heroes: [] }, null));
});

// The file is public and in the repository
test("the file holds totals of heroes, and nothing about a player", () => {
  const formats = new Set<string>(["all", ...Object.values(GameFormat)]);
  const known = (text: string) => formats.has(text) || getHeroByName(text) || /^\d{4}-\d\d-\d\d$/.test(text);
  const keys = new Set(
    "asOf recentSince site matches players allTime recent heroes hero events winRate wins share top8s eventWins matchups".split(
      " ",
    ),
  );
  const look = (value: unknown): void => {
    if (typeof value === "string") assert.ok(known(value), value);
    else if (Array.isArray(value)) value.forEach(look);
    else if (value && typeof value === "object")
      for (const [key, inner] of Object.entries(value)) {
        assert.ok(keys.has(key) || formats.has(key), key);
        look(inner);
      }
    else assert.ok(Number.isFinite(value));
  };
  look(communityNumbers);
});

test("every hero has a page, and its sentences are complete", () => {
  assert.equal(new Set(heroPages.map((p) => heroHref(p.hero.name))).size, heroPages.length);
  for (const page of heroPages) {
    assert.equal(heroPageBySlug(page.hero.cardIdentifier), page);
    const text = heroSentences(page).join(" ");
    assert.match(text, /^\S.* in Flesh and Blood\./);
    assert.doesNotMatch(text, /undefined|null|NaN|Infinity|\b0 (matches|players)|\s{2}/, page.hero.name);
  }
});

test("a hero that people can play now is compared with heroes they can still meet", () => {
  let left = 0;
  for (const page of heroPages) {
    const named = page.numbers && namedMatchups(page.numbers);
    if (!named || !page.hero.legalFormats.includes(named.format as GameFormat)) continue;
    for (const [opponent] of [named.best, named.hardest])
      assert.ok(getHeroByName(opponent)!.legalFormats.includes(named.format as GameFormat), page.hero.name);
    assert.equal(heroSentences(page).join(" ").includes("Among the heroes that are still legal"), named.legalOnly);
    if (named.legalOnly) left++;
  }
  assert.ok(left > 0);
});

test("a format page is about heroes that people can play now", () => {
  for (const { format } of FORMAT_PAGES) {
    const [, most, best, gone = ""] = formatSentences(format);
    assert.doesNotMatch(most + best + gone, /undefined|null|NaN/);
    for (const { name } of recentHeroes(format)) {
      const legal = getHeroByName(name)!.legalFormats.includes(format);
      if (!legal) assert.ok(!most.includes(name) && !best.includes(name), `${name} in ${format}`);
      else assert.ok(!gone.includes(name), `${name} in ${format}`);
    }
    const played = new Set(recentHeroes(format).map((h) => h.name));
    const pairs = largestMatchups(format, 20);
    assert.equal(pairs.length, 20);
    for (const { hero, matchup } of pairs)
      for (const name of [hero, matchup[0]])
        assert.ok(played.has(name) && getHeroByName(name)!.legalFormats.includes(format), `${name} in ${format}`);
  }
});

test("the sitemap and llms.txt only name pages that exist", async () => {
  const exists = (path: string) =>
    ["", ...FORMAT_PAGES.map((f) => `/meta/${f.slug}`), ...heroPages.map((p) => heroHref(p.hero.name))].includes(
      path,
    ) || existsSync(`src/app${path}/page.tsx`);
  const site = "https://www.fabstats.net";
  const inSitemap = sitemap().map((page) => page.url.slice(site.length));
  assert.equal(new Set(inSitemap).size, inSitemap.length);
  assert.deepEqual(
    inSitemap.filter((path) => !exists(path)),
    [],
  );
  const inText = [...(await llmsTxt().text()).matchAll(/\]\(https:\/\/www\.fabstats\.net([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(inText.length > 100);
  assert.deepEqual(
    inText.filter((path) => !exists(path)),
    [],
  );
});

test("the Meta, format and hero pages have a share picture", async (t) => {
  t.mock.method(globalThis, "fetch", () => Promise.reject(new Error("no portraits here")));
  assert.match(JSON.stringify(await renderMeta()), /Silver Age.*fabstats\.net\/meta"/);
  for (const { slug, format } of FORMAT_PAGES)
    assert.ok(JSON.stringify(await renderFormat(slug)).includes(legalHeroes(format)[0].name), slug);
  for (const { hero } of heroPages)
    assert.ok(JSON.stringify(await renderHero(hero.cardIdentifier)).includes(hero.name.replace("α", "a")), hero.name);
  assert.equal(await renderFormat("x"), null);
  assert.equal(await renderHero("x"), null);
});

test("the browser doesn't load the whole file", () => {
  const read = (file: string) => readFileSync(file, "utf8");
  const file = (from: string, to: string) => {
    if (!/^[.@]/.test(to) || (to.startsWith("@") && !to.startsWith("@/"))) return null;
    const base = normalize(to.startsWith("@/") ? join("src", to.slice(2)) : join(dirname(from), to));
    return (
      [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
        (f) => /\.tsx?$/.test(f) && existsSync(f),
      ) ?? null
    );
  };
  const loadedBy = new Map<string, string>();
  const todo = readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((f) => join("src", f))
    .filter((f) => /\.tsx?$/.test(f) && /^\uFEFF?["']use client["']/.test(read(f)));
  assert.ok(todo.length > 100);
  for (const from of todo)
    for (const [, to] of read(from).matchAll(/(?:^|\n)(?:import|export)\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/g)) {
      const next = file(from, to);
      if (next && !loadedBy.has(next)) {
        loadedBy.set(next, from);
        todo.push(next);
      }
    }
  assert.ok(loadedBy.has(normalize("src/lib/heroes.ts")));
  assert.equal(loadedBy.get(normalize("src/lib/community-numbers.ts")), undefined);
});
