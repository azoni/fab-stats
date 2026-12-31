/**
 * What the server writes into a player's page (netlify/edge-functions/og-rewrite.ts), and whether the
 * page's code finds it there.
 *
 * Usage:  npx tsx --test scripts/player-page.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import "./firebase-env"; // before anything that starts Firebase
import { ProfileLoading } from "@/components/profile/ProfileLoading";
import { readDocument } from "@/lib/firestore-direct";
import { getPlayerMatches } from "@/lib/player-matches";
import { playerInPage } from "@/lib/player-in-page";

const built = `<html><head><meta charSet="utf-8"/><link rel="stylesheet" href="/a.css"/><title>Player Profile | FaB Stats</title><meta property="og:title" content="Player Profile | FaB Stats"/></head><body>${renderToStaticMarkup(createElement(ProfileLoading))}</body></html>`;

const text = (stringValue: string) => ({ stringValue });
const count = (integerValue: number) => ({ integerValue: String(integerValue) });
const entry = {
  name: "projects/demo/databases/(default)/documents/leaderboard/u1",
  fields: {
    username: text("wren"),
    displayName: text('Wren "$1" <Fieldtest>'),
    photoUrl: text("https://example.com/a b.png?c=\\"),
    topHero: text("Fang, Dracai of Blades"),
    totalMatches: count(590),
    totalWins: count(366),
    totalLosses: count(211),
    winRate: { doubleValue: 62.0338 },
    eventsPlayed: count(114),
    longestWinStreak: count(7),
    totalTop8s: count(22),
  },
};

/** The page at an address, with the database's answer to the one question about the player */
async function open(address: string, answer: unknown) {
  (globalThis as { Deno?: unknown }).Deno = { env: { get: (name: string) => process.env[name] } };
  const { default: handler } = await import("../netlify/edge-functions/og-rewrite");
  let asked = "";
  globalThis.fetch = (async (_: string, init: RequestInit) => {
    asked = init.body as string;
    return Response.json(answer);
  }) as typeof fetch;
  const next = async () => new Response(built, { headers: { "content-type": "text/html", etag: '"old"' } });
  const page = await handler(new Request(`https://www.fabstats.net${address}`), { next });
  return { html: await page.text(), headers: page.headers, asked };
}
const wordsOf = (html: string, awaits: string) =>
  html.match(new RegExp(`<\\w+ data-awaits="${awaits}" class="([^"]*)">([^<]*)<`))!.slice(1);

test("a player's name and numbers stand in the page, and the address says whose they are", async () => {
  const { html, headers, asked } = await open("/player/Wren", [{ document: entry }]);
  const { filters } = JSON.parse(asked).structuredQuery.where.compositeFilter;
  assert.deepEqual(
    filters.map((f: { fieldFilter: { field: object; value: object } }) => [f.fieldFilter.field, f.fieldFilter.value]),
    [
      [{ fieldPath: "username" }, { stringValue: "wren" }],
      [{ fieldPath: "isPublic" }, { booleanValue: true }],
      [{ fieldPath: "hideFromGuests" }, { booleanValue: false }],
    ],
  );
  const name = "Wren &quot;$1&quot; &lt;Fieldtest&gt;";
  assert.ok(html.includes(`<title>${name} | FaB Stats</title>`));
  assert.ok(html.includes(`<meta property="og:title" content="${name} | FaB Stats"/>`));
  assert.match(html, /name="twitter:description" content="62\.0% win rate across 590 matches · 366W-211L/);
  for (const [awaits, words] of [
    ["name", name],
    ["username", "@wren"],
    ["winRate", "62.0%"],
    ["totalMatches", "590"],
    ["eventsPlayed", "114"],
    ["longestWinStreak", "7"],
    ["initial", ""], // the picture is in its place
  ]) {
    const [className, written] = wordsOf(html, awaits);
    assert.equal(written, words);
    assert.doesNotMatch(className, /awaits-words/, `${awaits} is no longer a grey bar`);
  }
  assert.ok(html.includes('--player-picture:url("https://example.com/a%20b.png?c=%5C")'));
  assert.equal(headers.get("etag"), null, "the page isn't the file any more");
});

test("whom guests may not see isn't named, and the bars stay", async () => {
  const { html } = await open("/player/Wren", [{ readTime: "2026-12-31T00:00:00Z" }]);
  assert.ok(html.includes("<title>Wren's FaB Stats</title>"));
  assert.doesNotMatch(html, /player-in-page|earlyMatches|ld\+json/);
  assert.match(wordsOf(html, "name")[0], /awaits-words/);
});

test("a guest's code takes the answers to the questions that went out with the page", async () => {
  const { html } = await open("/player/wren", [{ document: entry }]);
  const [, early] = html.match(/<head><meta charSet="utf-8"\/><script>(try\{.*?)<\/script><link rel="stylesheet"/)!;
  const [, written] = html.match(/id="player-in-page">(.*?)<\/script>/)!;

  const links: { href?: string }[] = [];
  const page = {
    createElement: () => ({}),
    head: { appendChild: (link: object) => links.push(link) },
    getElementById: () => ({ textContent: written }),
  };
  const window = {} as Window;
  Object.assign(globalThis, { window, document: page });
  const asked: [string, RequestInit][] = [];
  const answer = { fields: ["id"], players: { u1: [["m1"]] }, named: ["Rin"], closed: [], later: [] };
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    asked.push([url, init]);
    return Response.json(url.startsWith("/api/") ? answer : { fields: { username: text("wren") } });
  }) as typeof fetch;

  const run = (known: string | null) =>
    new Function("window", "document", "localStorage", early)(window, page, { getItem: () => known });
  run("2026-12-30");
  assert.equal(asked.length, 0, "not where somebody was signed in");
  run(null);
  assert.equal(asked.length, 1);

  assert.deepEqual(playerInPage("Wren"), { uid: "u1", username: "wren", displayName: 'Wren "$1" <Fieldtest>' });
  assert.equal(playerInPage("rin"), undefined);

  const seen = await getPlayerMatches([{ uid: "u1" }]);
  assert.equal(seen.matches.get("u1")?.length, 1);
  assert.equal(asked.length, 1, "the matches aren't asked for again");
  await getPlayerMatches([{ uid: "u1" }]);
  assert.equal(asked.length, 2, "but the next time they are");

  await readDocument("users/u1/profile/main");
  const [url, init] = asked.at(-1)!;
  assert.equal(url, links[0].href, "the browser recognises the question by its address");
  assert.equal(init.headers, undefined, "and by its headers");
});
