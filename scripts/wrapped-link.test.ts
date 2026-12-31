/** Links to players' Wrapped foils: what is kept, what is refused, and what a chat gets to see. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import {
  askedFor,
  cleanFoil,
  foilDescription,
  isLinkId,
  jpegSize,
  LINK_VISITS,
  toSharedFoil,
  toYearCard,
  usernameOf,
  visitDay,
} from "@/lib/wrapped-link";
import { buildWrappedCards, type WrappedRanks } from "@/lib/wrapped-cards";
import ranks from "@/lib/generated/wrapped-ranks.json";
import { EXAMPLE_NAME, EXAMPLE_YEAR } from "@/lib/wrapped-example";
import rewrite from "../netlify/edge-functions/og-rewrite-wrapped";
import { HANDLED } from "../netlify/functions/lib/account-deletion";
import {
  cacheTag,
  countVisit,
  LINKS,
  readLink,
  readPicture,
  removeLinks,
  saveLink,
} from "../netlify/functions/lib/wrapped-links";

const card = (showWinRate: boolean) =>
  buildWrappedCards(EXAMPLE_YEAR, { year: "2026", playerName: EXAMPLE_NAME, showWinRate, ranks: null }).at(-1)!;
const foil = toSharedFoil("2026", card(true));

/** The beginning of a JPEG, with a note in it that has to be skipped */
const jpeg = (w: number, h: number, extra = 0) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0x00, 0x04, 0xff, 0xc0]),
    Buffer.from([0xff, 0xc2, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0]),
    Buffer.alloc(extra),
  ]);
const picture = jpeg(1200, 630).toString("base64");

type Doc = Record<string, unknown>;

/** As much of Firestore as the links need */
function database(docs: Record<string, Doc> = {}) {
  const snapshot = (path: string) => ({
    id: path.split("/").at(-1)!,
    get: (field: string) => docs[path]?.[field],
    ref: { delete: async () => void delete docs[path] },
  });
  const ref = (path: string) => ({
    path,
    get: async () => snapshot(path),
    create: async (doc: Doc) => {
      assert.ok(!docs[path], "it never writes over another link");
      docs[path] = doc;
    },
  });
  const db = {
    doc: ref,
    getAll: async ({ path }: { path: string }) => [snapshot(path)],
    collection: (name: string) => ({
      doc: (id: string) => ref(`${name}/${id}`),
      where: (field: string, _is: string, value: unknown) => ({
        select: () => ({
          get: async () => {
            const found = Object.keys(docs).filter((p) => p.startsWith(`${name}/`) && docs[p][field] === value);
            return { docs: found.map(snapshot), size: found.length };
          },
        }),
      }),
    }),
  };
  return db as unknown as Firestore;
}
const withPlayer = (docs: Record<string, Doc> = {}) => {
  docs["users/u1/profile/main"] = { username: "Rin-of-Aria", displayName: "Rin of Aria" };
  return docs;
};
async function save(db: Firestore, given: unknown = foil, uid = "u1", shot = picture) {
  const saved = await saveLink(db, uid, { foil: given, picture: shot });
  assert.ok("id" in saved, "error" in saved ? saved.error : "");
  return saved.id;
}

test("a foil comes back from its link as it was", async () => {
  const docs = withPlayer();
  const db = database(docs);
  const id = await save(db);
  assert.ok(isLinkId(id));
  assert.equal(usernameOf(id), "rin-of-aria");
  const link = (await readLink(db, id))!;
  assert.deepEqual(link.foil, { ...JSON.parse(JSON.stringify(foil)), name: "Rin of Aria" });
  assert.equal(link.title, "Rin of Aria's 2026 in Flesh and Blood");
  assert.ok(link.picture.includes(encodeURIComponent(`/og/wrapped/${id}.jpg`)));
  assert.equal(Buffer.from((await readPicture(db, id))!).toString("base64"), picture);
  // And it's drawn from the same things as in the pack
  const { because, honor, ...printed } = { ...card(true), name: "Rin of Aria" };
  const { honor: sameHonor, ...again } = toYearCard(link.foil);
  assert.deepEqual(again, JSON.parse(JSON.stringify(printed)));
  assert.equal(sameHonor?.event, honor?.event);
  assert.ok(because);
});

test("the same foil keeps its link, another one gets a new one", async () => {
  const db = database(withPlayer());
  const id = await save(db);
  assert.equal(await save(db), id);
  assert.notEqual(await save(db, toSharedFoil("2026", card(false))), id);
});

test("a new name is on the next link", async () => {
  const docs = withPlayer();
  const db = database(docs);
  const id = await save(db);
  docs["users/u1/profile/main"].displayName = "Somebody else";
  const next = await save(db);
  assert.notEqual(next, id);
  assert.equal((await readLink(db, next))?.foil.name, "Somebody else");
});

test("the name on a link is the one of the account, not the one that was sent", async () => {
  const db = database(withPlayer());
  assert.equal((await readLink(db, await save(db, { ...foil, name: "A famous player" })))?.foil.name, "Rin of Aria");
});

test("every kind of year fits behind a link", () => {
  const [big] = EXAMPLE_YEAR.bigFinishes;
  const years: Partial<typeof EXAMPLE_YEAR>[] = [
    {},
    { bigFinishes: [{ ...big, result: "champion", eventType: "ProQuest", event: "ProQuest" }] },
    { bigFinishes: [{ ...big, result: "day2", event: "Calling S\u00e3o Paulo" }] },
    { bigFinishes: [] },
    { bigFinishes: [], dateRange: { first: "2026-05-02", last: "2026-05-02" }, totalMatches: 1204, totalEvents: 1 },
    { mostPlayedHero: { name: "Dash I/O", matches: 9, winRate: 50 }, opponents: 0, daysPlayed: 1 },
    { mostPlayedHero: null, heroes: [] },
  ];
  for (const change of years)
    for (const showWinRate of [true, false])
      for (const compared of [null, ranks as WrappedRanks]) {
        const options = { year: "2026", playerName: "Rin", showWinRate, ranks: compared };
        const card = buildWrappedCards({ ...EXAMPLE_YEAR, ...change }, options).at(-1)!;
        const sent = JSON.parse(JSON.stringify(toSharedFoil("2026", card)));
        assert.deepEqual(cleanFoil(sent), { ...sent, name: "" }, card.flavor);
      }
});

test("nothing is kept that isn't on a card", () => {
  const extra = { ...foil, email: "a@b.c", opponents: ["x"], honor: { ...foil.honor, eventName: "x", wins: 9 } };
  assert.deepEqual(cleanFoil(extra), { ...JSON.parse(JSON.stringify(foil)), name: "" });
  for (const wrong of [
    null,
    "foil",
    {},
    { ...foil, year: "26" },
    { ...foil, type: "<b>Warrior</b>" },
    { ...foil, type: "" },
    { ...foil, flavor: "Look at https://example.com" },
    { ...foil, flavor: "x".repeat(91) },
    { ...foil, columns: foil.columns.slice(1) },
    { ...foil, columns: [null, null, null] },
    { ...foil, columns: foil.columns.map((c) => ({ ...c, value: "many" })) },
    { ...foil, honor: { ...foil.honor, result: "toString" } },
    { ...foil, honor: { ...foil.honor, event: "<script>" } },
  ])
    assert.equal(cleanFoil(wrong), null, JSON.stringify(wrong));
});

test("only a picture of the right shape and size is taken", async () => {
  const db = database(withPlayer());
  assert.deepEqual(jpegSize(jpeg(1200, 630)), { w: 1200, h: 630 });
  assert.equal(jpegSize(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(jpegSize(Buffer.from([0xff, 0xd8, 0xff])), null);
  for (const wrong of [
    "",
    Buffer.from("GIF89a").toString("base64"),
    jpeg(630, 1200).toString("base64"),
    jpeg(1200, 630, 500_000).toString("base64"),
  ]) {
    const saved = await saveLink(db, "u1", { foil, picture: wrong });
    assert.equal("status" in saved && saved.status, 400);
  }
  assert.equal("status" in (await saveLink(db, "u1", null)), true);
});

test("without a profile, or with too many links, there is no new one", async () => {
  const docs = withPlayer();
  const refused = async (uid: string) => {
    const saved = await saveLink(database(docs), uid, { foil, picture });
    return "status" in saved && saved.status;
  };
  assert.equal(await refused("u2"), 403);
  for (let i = 0; i < 200; i++) docs[`${LINKS}/x-${i}`] = { uid: "u1" };
  assert.equal(await refused("u1"), 429);
});

test("taking them down removes the player's own links only", async () => {
  const docs = withPlayer();
  docs["users/u2/profile/main"] = { username: "other", displayName: "Other" };
  const db = database(docs);
  const [mine, theirs] = [await save(db), await save(db, foil, "u2")];
  await save(db, toSharedFoil("2026", card(false)));
  const forgotten: string[][] = [];
  const forget = async (tags: string[]) => void forgotten.push(tags);
  assert.equal(await removeLinks(db, "u1", forget), 2);
  assert.deepEqual(forgotten, [[cacheTag(mine)]], "both links are cached under one name");
  assert.notEqual(cacheTag(mine), cacheTag(theirs));
  assert.equal(await removeLinks(db, "u1", forget), 0);
  assert.equal(forgotten.length, 1, "without links there is nothing to forget");
  assert.equal(await readLink(db, mine), null);
  assert.equal(await readPicture(db, mine), null);
  assert.ok(await readLink(db, theirs));
  assert.ok(HANDLED.has(LINKS), "a deleted account takes its links along");
});

test("links are down even if the cache can't be told", async (t) => {
  const note = t.mock.method(console, "error", () => {});
  const db = database(withPlayer());
  const id = await save(db);
  assert.equal(await removeLinks(db, "u1", () => Promise.reject(new Error("503"))), 1);
  assert.equal(await readLink(db, id), null);
  assert.equal(note.mock.callCount(), 1);
});

test("an address that nobody made finds nothing", async () => {
  const db = database({ "wrappedLinks/../users": { foil } });
  for (const id of ["", "_", "../users", "azoni", "azoni-ABC123", "a-abc123", `${"x".repeat(21)}-abc123`])
    assert.equal(await readLink(db, id), null, id);
});

test("a chat reads the big result, the numbers and a question", () => {
  const [first, ...rest] = foilDescription(foil).split(". ");
  assert.equal(first, foil.flavor);
  assert.match(rest.join(". "), /: \d+ matches, \d+ events, \d+% won\. What's in your pack\?$/);
  assert.ok(!foilDescription({ ...foil, honor: undefined }).includes(foil.flavor));
});

// ── How often links are opened ──

const PHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

/** What a visit writes, and where */
async function written(browser: string | null, now?: string) {
  const writes: { path: string; data: Doc; options: unknown }[] = [];
  const doc = (path: string) => ({
    set: async (data: Doc, options: unknown) => void writes.push({ path, data, options }),
  });
  const counted = await countVisit({ doc } as unknown as Firestore, browser, now ? new Date(now) : undefined);
  assert.equal(writes.length, counted ? 1 : 0);
  return writes[0];
}

test("a visit adds one to its day, and says nothing else", async () => {
  const { path, data, options } = await written(PHONE, "2026-12-31T20:00:00Z");
  assert.equal(path, LINK_VISITS);
  assert.deepEqual(Object.keys(data), ["2026-12-31"]);
  assert.ok((data["2026-12-31"] as FieldValue).isEqual(FieldValue.increment(1)));
  assert.deepEqual(options, { merge: true }, "the other days stay");
  assert.ok(await written(PHONE), "without a time it's now");
});

test("a day begins and ends at midnight Pacific time, in summer as well", () => {
  for (const [time, day] of [
    ["2027-01-01T07:59:59Z", "2026-12-31"],
    ["2027-01-01T08:00:00Z", "2027-01-01"],
    ["2027-07-01T06:59:59Z", "2027-06-30"],
    ["2027-07-01T07:00:00Z", "2027-07-01"],
  ])
    assert.equal(visitDay(new Date(time)), day);
});

test("apps that only fetch a preview don't count", async () => {
  for (const machine of [
    null,
    "",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "Twitterbot/1.0",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36",
  ])
    assert.equal(await written(machine), undefined, String(machine));
});

test("what people open links with counts, also inside of other apps", async () => {
  for (const browser of [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0",
    `${PHONE} [FBAN/FBIOS;FBAV/530.0.0.0;FBDV/iPhone17,1]`,
    `${PHONE} Instagram 410.0.0.0`,
    "Mozilla/5.0 (Linux; Android 16; Pixel 10 Build/BP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36",
  ])
    assert.ok(await written(browser), browser);
});

// ── The page behind it ──

const PAGE = `<html><head><title>Wrapped</title><meta name="description" content="Any year"/><link rel="canonical" href="https://www.fabstats.net/wrapped/_"/><meta property="og:title" content="Any title"/><meta property="og:image" content="https://www.fabstats.net/wrapped/link-2026.jpg"/><meta name="twitter:image" content="old"/></head><body><h1 data-awaits="title" class="big invisible">A year</h1><p data-awaits="invitation" class="text mt-3 invisible">A foil.</p><p class="invisible">x</p></body></html>`;

async function visit(
  path: string,
  answer: (url: string) => Response,
  next = async () => new Response(PAGE, { headers: { "content-type": "text/html; charset=UTF-8", etag: "x" } }),
) {
  const asked: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: URL) => (asked.push(String(url)), answer(String(url)))) as typeof fetch;
  try {
    const response = await rewrite(new Request(`https://www.fabstats.net${path}`), { next });
    return { html: await response.text(), asked, response };
  } finally {
    globalThis.fetch = real;
  }
}

test("the picture is found by its own address", () => {
  const ask = (path: string) => askedFor(new URL(path, "https://www.fabstats.net"));
  assert.deepEqual(ask("/og/wrapped/rin-of-aria-a1b2c3.jpg"), { id: "rin-of-aria-a1b2c3", picture: true });
  const here = "/.netlify/functions/wrapped-link";
  assert.deepEqual(ask(`${here}?id=rin-a1b2c3`), { id: "rin-a1b2c3", picture: false });
  assert.deepEqual(ask(here), { id: null, picture: false });
});

test("the head names the player and shows the foil, and the page gets the card", async () => {
  const named = { ...foil, name: `$1 "Rin" </script><b>` };
  const link = {
    foil: named,
    title: `${named.name}'s 2026`,
    description: "A & B",
    invitation: `From ${named.name}`,
    picture: "/x?w=1&q=2",
  };
  const { html, asked, response } = await visit("/wrapped/rin-of-aria-a1b2c3", () => Response.json(link));
  assert.deepEqual(asked, ["https://www.fabstats.net/.netlify/functions/wrapped-link?id=rin-of-aria-a1b2c3"]);
  assert.ok(html.includes("<title>$1 &quot;Rin&quot; &lt;/script&gt;&lt;b&gt;'s 2026</title>"));
  assert.equal(html.match(/property="og:title"/g)?.length, 1);
  assert.equal(
    html.match(/https:\/\/www\.fabstats\.net\/og\/wrapped\/rin-of-aria-a1b2c3\.jpg/g)?.length,
    2,
    "for chats and for X",
  );
  assert.ok(html.includes('<link rel="canonical" href="https://www.fabstats.net/wrapped/rin-of-aria-a1b2c3"/>'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image"/>'));
  assert.ok(html.includes('<meta name="description" content="A &amp; B"/>'));
  assert.ok(!html.includes("link-2026.jpg"));
  const data = /<script type="application\/json" id="shared-foil" data-link="rin-of-aria-a1b2c3">(.*?)<\/script>/.exec(
    html,
  )![1];
  assert.deepEqual(JSON.parse(data), JSON.parse(JSON.stringify(link)));
  assert.equal(response.headers.get("etag"), null);
  assert.ok(html.includes('fetchpriority="high" href="/x?w=1&amp;q=2"/><style>:root{--shared-foil:url("/x?w=1&q=2")}'));
  // The words are there before the page's code, and only those that waited for it
  const [name, words] = ["$1 &quot;Rin&quot; &lt;/script&gt;&lt;b&gt;", '<p class="invisible">x</p>'];
  assert.ok(html.includes(`<h1 data-awaits="title" class="big">${name}'s 2026</h1>`));
  assert.ok(html.includes(`<p data-awaits="invitation" class="text mt-3">From ${name}</p>${words}`));
});

test("a page that doesn't come is asked for a second time", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const title = "Rin's 2026";
  const answer = (url: string) =>
    url.endsWith("/wrapped/_")
      ? new Response(PAGE)
      : Response.json({ foil, title, description: "", invitation: "", picture: "" });
  for (const next of [() => new Promise<Response>(() => {}), () => Promise.reject<Response>(new Error("crashed"))]) {
    const visiting = visit("/wrapped/rin-a1b2c3", answer, next);
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(3000);
    const { html, asked } = await visiting;
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.ok(asked.includes("https://www.fabstats.net/wrapped/_"));
  }
});

test("without such a link, or without an answer, the page stays as it is", async () => {
  assert.equal((await visit("/wrapped/rin-a1b2c3", () => Response.json({}, { status: 404 }))).html, PAGE);
  assert.equal(
    (
      await visit("/wrapped/rin-a1b2c3", () => {
        throw new Error("no network");
      })
    ).html,
    PAGE,
  );
  const { html, asked } = await visit("/wrapped/_", () => Response.json({}));
  assert.equal(html, PAGE);
  assert.deepEqual(asked, []);
});
