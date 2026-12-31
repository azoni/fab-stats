/**
 * A player's page, /player/<username>. If guests may see the player, it's written into the page who that
 * is and their main numbers: into the head for the preview in chats and posts, and into the page itself,
 * where they are there long before its code. A visitor's first two questions to the server go out from
 * here as well. Whom the server doesn't name, the page finds by itself.
 */
import { findPage, forScript, setMeta, setTitle, setWords } from "./lib/page.ts";

declare const Deno: { env: { get(name: string): string | undefined } };

/** From the entry in the leaderboard */
interface Player {
  uid: string;
  username: string;
  displayName: string;
  photoUrl: string;
  totalMatches: number;
  totalWins: number;
  totalLosses: number;
  winRate: number;
  eventsPlayed: number;
  longestWinStreak: number;
  /** Empty until the player says which heroes they play */
  topHero: string;
  totalTop8s: number;
}

const WORDS = ["username", "displayName", "photoUrl", "topHero"] as const;
const NUMBERS = [
  "totalMatches",
  "totalWins",
  "totalLosses",
  "winRate",
  "eventsPlayed",
  "longestWinStreak",
  "totalTop8s",
] as const;

const DATABASE = `https://firestore.googleapis.com/v1/projects/${Deno.env.get("NEXT_PUBLIC_FIREBASE_PROJECT_ID")}/databases/(default)/documents`;

async function findPlayer(username: string): Promise<Player | null> {
  const is = (fieldPath: string, value: object) => ({ fieldFilter: { field: { fieldPath }, op: "EQUAL", value } });
  try {
    const answer = await fetch(`${DATABASE}:runQuery?key=${Deno.env.get("NEXT_PUBLIC_FIREBASE_API_KEY")}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "leaderboard" }],
          select: { fields: [...WORDS, ...NUMBERS].map((fieldPath) => ({ fieldPath })) },
          // The filters after the username are the ones the rules ask of a visitor.
          where: {
            compositeFilter: {
              op: "AND",
              filters: [
                is("username", { stringValue: username.toLowerCase() }),
                is("isPublic", { booleanValue: true }),
                is("hideFromGuests", { booleanValue: false }),
              ],
            },
          },
          limit: 1,
        },
      }),
      signal: AbortSignal.timeout(4000),
    });
    const entry = answer.ok ? (await answer.json())[0]?.document : undefined;
    if (!entry) return null;
    const field = (name: string) => entry.fields[name] ?? {};
    const player = { uid: entry.name.slice(entry.name.lastIndexOf("/") + 1) } as Player;
    for (const name of WORDS) player[name] = field(name).stringValue ?? "";
    for (const name of NUMBERS) player[name] = Number(field(name).integerValue ?? field(name).doubleValue ?? 0);
    player.displayName ||= player.username;
    if (player.topHero === "Unknown") player.topHero = "";
    return player;
  } catch {
    return null;
  }
}

/** Players choose their picture themselves, and this goes into a style: only what can't end it early */
function pictureOf({ photoUrl }: Player): string {
  if (/^data:image\/[a-z]+;base64,[\w+/=]+$/.test(photoUrl)) return photoUrl.length < 60_000 ? photoUrl : "";
  try {
    const { protocol, href } = new URL(photoUrl);
    return protocol === "https:" ? href.replace(/\\/g, "%5C") : "";
  } catch {
    return "";
  }
}

/** The same schema.org Person as in src/lib/kg/json-ld.ts, which can't be imported here */
const person = (player: Player, address: string) => ({
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": address,
  name: player.displayName,
  alternateName: player.username,
  identifier: player.username,
  url: address,
  description:
    `${player.winRate.toFixed(1)}% win rate across ${player.totalMatches} matches in Flesh and Blood TCG.` +
    (player.topHero ? ` Most-played hero: ${player.topHero}.` : "") +
    (player.totalTop8s > 0 ? ` ${player.totalTop8s} Top 8 finish${player.totalTop8s !== 1 ? "es" : ""}.` : ""),
});

/** Asks for the player's profile and matches before the page's code is there to do it. Only on devices
 *  where nobody was signed in: for the player themselves the answers are others. The code finds them
 *  with the same questions (src/lib/player-matches.ts, src/lib/firestore-direct.ts). It has to stand
 *  before the styles, because a script behind them waits until they are loaded. */
const askEarly = ({ uid }: Player) =>
  `try{if(!localStorage.getItem("fab_last_visit_date")){var b=${forScript(JSON.stringify({ players: [{ uid }] }))},l=document.createElement("link");window.earlyMatches={body:b,answer:fetch("/api/player-matches",{method:"POST",headers:{"content-type":"application/json"},body:b})};window.earlyMatches.answer.catch(function(){});l.rel="preload";l.as="fetch";l.crossOrigin="anonymous";l.href=${forScript(`${DATABASE}/users/${uid}/profile/main`)};document.head.appendChild(l)}}catch(e){}`;

/** Which addresses are meant stands in netlify.toml. If something goes wrong here, the page comes as it is. */
export const config = { onError: "bypass" };

export default async function handler(request: Request, context: { next: () => Promise<Response> }) {
  const url = new URL(request.url);
  const username = decodeURIComponent(url.pathname.split("/")[2] ?? "");
  if (!username || username === "_") return context.next();

  const [page, player] = await Promise.all([
    findPage(() => context.next(), new URL("/player/_", url)),
    findPlayer(username),
  ]);
  if (!page.headers.get("content-type")?.includes("text/html")) return new Response(page.html, page);

  const address = `https://www.fabstats.net/player/${encodeURIComponent(username)}`;
  const picture = `https://www.fabstats.net/og/player/${encodeURIComponent(username)}.png`;
  const title = player ? `${player.displayName} | FaB Stats` : `${username}'s FaB Stats`;
  const description = player
    ? `${player.winRate.toFixed(1)}% win rate across ${player.totalMatches} matches · ${player.totalWins}W-${player.totalLosses}L${player.topHero ? ` · Playing ${player.topHero}` : ""}${player.totalTop8s > 0 ? ` · ${player.totalTop8s} Top 8 finish${player.totalTop8s !== 1 ? "es" : ""}` : ""} · Track your stats at fabstats.net`
    : `View ${username}'s Flesh and Blood tournament stats, win rate, and match history on FaB Stats.`;

  let html = setTitle(page.html, title);
  for (const [attribute, key, value] of [
    ["name", "description", description],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", address],
    ["property", "og:image", picture],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", picture],
  ] as const)
    html = setMeta(html, attribute, key, value);
  return new Response(player ? withPlayer(html, player, address) : html, page);
}

/** For the page itself: the words go into `ProfileLoading.tsx` */
function withPlayer(html: string, player: Player, address: string): string {
  const picture = pictureOf(player);
  html = setWords(html, "initial", picture ? "" : player.displayName.charAt(0).toUpperCase());
  html = setWords(html, "name", player.displayName);
  html = setWords(html, "username", `@${player.username}`);
  if (player.totalMatches > 0) {
    html = setWords(html, "winRate", `${player.winRate.toFixed(1)}%`);
    html = setWords(html, "totalMatches", String(player.totalMatches));
    html = setWords(html, "eventsPlayed", String(player.eventsPlayed));
    html = setWords(html, "longestWinStreak", String(player.longestWinStreak));
  }
  const { uid, username, displayName } = player;
  const forPage = [
    `<script type="application/json" id="player-in-page">${forScript({ uid, username, displayName })}</script>`,
    `<script type="application/ld+json">${forScript(person(player, address))}</script>`,
    picture && `<style>:root{--player-picture:url("${picture}")}</style>`,
  ].join("");
  return html
    .replace("</head>", () => `${forPage}</head>`)
    .replace(/<head>(<meta charset[^>]*>)?/i, (start) => `${start}<script>${askEarly(player)}</script>`);
}
