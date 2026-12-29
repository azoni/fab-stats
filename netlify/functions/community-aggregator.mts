// Materializes a single community player-directory doc from the usernames +
// leaderboard collections.
//
// Why:
//   The /players directory wants to list ALL registered players (~3.7k), not
//   just the ~2.5k with a public leaderboard entry. Reading the whole usernames
//   collection client-side per visitor would be a Firestore quota sink, so this
//   function precomputes one compact doc the client reads in a single request.
//
// Schedule:
//   Every 12 hours (players/stats change slowly; a directory doesn't need to be
//   real-time). First run after deploy publishes the doc.
//
// Manual trigger (auth via AGGREGATOR_TOKEN):
//   GET /.netlify/functions/community-aggregator?mode=full&token=...
//
// Writes:
//   community/_players      — { v, players: CompactPlayer[], count, withStats,
//                               truncated, bytes, updatedAt }
//   Copies of names and privacy settings that differ from the profile, see
//   ./lib/profile-copies.ts

import type { Config } from "@netlify/functions";
import type { DocumentSnapshot, QuerySnapshot } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin.ts";
import { PROFILE_FIELDS, correctProfileCopies, type ProfileCopy } from "./lib/profile-copies.ts";

// Hard-blocked test/spam accounts — mirror of src/lib/blocked-users.ts.
const BLOCKED_USER_IDS = new Set<string>([
  "L7Vd2uSxm8dKW2TSwo9Rd8ZFEYB3", // testtest / agentazoni — test account
]);

// Keep well under Firestore's 1MB doc limit (leave headroom for metadata).
const DOC_SIZE_LIMIT = 900_000;

// The heavy arrays (per hero, per store) stay out of the read.
const LEADERBOARD_FIELDS = [
  "userId", "photoUrl", "topHero", "totalMatches", "winRate",
  "eloRating", "teamName", "teamIconUrl", "teamVisibility", "createdAt", "updatedAt",
] as const;

interface ProfileDoc extends ProfileCopy {
  socialLinks?: SocialLinks;
}

interface LeaderboardDoc {
  userId: string;
  photoUrl?: string;
  topHero?: string;
  totalMatches?: number;
  winRate?: number;
  eloRating?: number;
  teamName?: string;
  teamIconUrl?: string;
  teamVisibility?: "public" | "private";
  createdAt?: string;
  updatedAt?: string;
}

/** Compact directory record — short keys to fit thousands of players in one
 *  doc. Expanded back to full names by src/lib/community-directory.ts. */
interface CompactPlayer {
  u: string; // username (doc id / link slug)
  d: string; // displayName
  h?: string; // topHero
  m?: number; // totalMatches
  w?: number; // winRate
  r?: number; // eloRating
  p?: string; // photoUrl
  t?: string; // teamName (public only)
  ti?: string; // teamIconUrl (public team only)
  c?: number; // createdAt (epoch seconds) — for "newest" sort
  v?: number; // lastVisit (epoch DAY seconds) — for "recently active" default sort
  l?: SocialLinks; // the links and tags the Players page shows
}

type SocialLinks = Record<string, string | string[]>;

// A Discord name stays on the profile (Settings says so).
const LINK_FIELDS = [
  "twitter", "fabrary", "fabraryName", "metafy", "metafyTitle", "metafyGuide", "metafyGuideTitle", "metafyProfile", "discoverTags",
];
const LINKS_MAX = 2_000; // characters; everybody shares one document

function directoryLinks(links: SocialLinks | undefined): SocialLinks | undefined {
  const shown = Object.fromEntries(LINK_FIELDS.filter((f) => links?.[f]?.length).map((f) => [f, links![f]]));
  const size = JSON.stringify(shown).length;
  return size > 2 && size <= LINKS_MAX ? shown : undefined;
}

function buildPlayers(
  usernames: QuerySnapshot,
  profiles: Map<string, ProfileDoc>,
  entries: LeaderboardDoc[],
  visits: DocumentSnapshot,
): { all: CompactPlayer[]; guest: CompactPlayer[]; withStats: number } {
  // uid -> last site-visit ISO timestamp (written on each signed-in page view).
  const lastVisitByUid = (visits.data() as Record<string, string> | undefined) || {};
  const lbByUid = new Map(entries.map((d) => [d.userId, d]));

  const all: CompactPlayer[] = []; // includes hideFromGuests players (auth-only doc)
  const guest: CompactPlayer[] = []; // excludes hideFromGuests players (public doc)
  let withStats = 0;

  for (const doc of usernames.docs) {
    const uname = doc.id; // username is the doc id (already lowercase)
    if (!uname) continue;
    const uid = doc.get("userId") as string | undefined;
    if (!uid || BLOCKED_USER_IDS.has(uid)) continue;

    // Public players who didn't opt out of the spotlight.
    const prof = profiles.get(uid);
    if (!prof?.isPublic || prof.hideFromSpotlight) continue;

    const lb = lbByUid.get(uid);
    const rec: CompactPlayer = { u: uname, d: (prof.displayName || uname).slice(0, 60) };
    const links = directoryLinks(prof.socialLinks);
    if (links) rec.l = links;
    if (lb) {
      if (lb.topHero && lb.topHero !== "Unknown") rec.h = lb.topHero;
      if (lb.totalMatches && lb.totalMatches > 0) {
        rec.m = lb.totalMatches;
        withStats++;
      }
      if (typeof lb.winRate === "number" && Number.isFinite(lb.winRate)) {
        rec.w = Math.round(lb.winRate * 10) / 10;
      }
      if (typeof lb.eloRating === "number" && Number.isFinite(lb.eloRating)) {
        rec.r = Math.round(lb.eloRating);
      }
      if (lb.photoUrl) rec.p = lb.photoUrl;
      if (lb.teamName && lb.teamVisibility !== "private") {
        rec.t = lb.teamName;
        if (lb.teamIconUrl) rec.ti = lb.teamIconUrl;
      }
      if (lb.createdAt) {
        const t = Date.parse(lb.createdAt);
        if (!Number.isNaN(t)) rec.c = Math.floor(t / 1000);
      }
    }
    // Recency for the "recently active" sort: prefer real last site-visit,
    // fall back to the leaderboard's last-recompute time. Bucketed to the day
    // so the world-readable doc doesn't republish precise last-visit times.
    const recency = lastVisitByUid[uid] || lb?.updatedAt;
    if (recency) {
      const t = Date.parse(recency);
      if (!Number.isNaN(t)) rec.v = Math.floor(t / 86_400_000) * 86_400;
    }

    all.push(rec);
    if (!prof.hideFromGuests) guest.push(rec);
  }

  // Default order: most-active first. Also makes the size-guard drop the
  // least-active tail if we ever approach the doc limit.
  const byMatches = (a: CompactPlayer, b: CompactPlayer) => (b.m || 0) - (a.m || 0);
  all.sort(byMatches);
  guest.sort(byMatches);
  return { all, guest, withStats };
}

/** Serialize under the doc-size limit: drop photo URLs first, then truncate the
 *  least-active tail as a last resort. Returns the list actually written. */
function fitToLimit(players: CompactPlayer[]): { list: CompactPlayer[]; truncated: number; bytes: number } {
  let list = players;
  let bytes = JSON.stringify(list).length;
  if (bytes > DOC_SIZE_LIMIT) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    list = players.map(({ p, ...rest }) => rest);
    bytes = JSON.stringify(list).length;
  }
  let truncated = 0;
  while (bytes > DOC_SIZE_LIMIT && list.length > 500) {
    const drop = Math.max(1, Math.ceil(list.length * 0.1));
    list = list.slice(0, list.length - drop);
    truncated += drop;
    bytes = JSON.stringify(list).length;
  }
  return { list, truncated, bytes };
}

async function run() {
  const db = getAdminDb();
  const [usernames, leaderboard, visits, profileDocs] = await Promise.all([
    db.collection("usernames").get(),
    db.collection("leaderboard").select(...new Set([...LEADERBOARD_FIELDS, ...PROFILE_FIELDS])).get(),
    db.collection("analytics").doc("userLastVisit").get(),
    db.collectionGroup("profile").select(...PROFILE_FIELDS, "socialLinks").get(),
  ]);
  // The profile says who may see a player; the leaderboard only repeats it, and
  // players without matches have no entry there.
  const profiles = new Map(profileDocs.docs.map((d) => [d.ref.parent.parent!.id, d.data() as ProfileDoc]));
  const entries = leaderboard.docs.map((d) => d.data() as LeaderboardDoc);
  const { all, guest, withStats } = buildPlayers(usernames, profiles, entries, visits);
  const now = new Date().toISOString();

  // Two docs enforce hideFromGuests at the rules layer (a client-side flag on a
  // world-readable doc is not a real barrier):
  //   community/_players       — guest-safe (hideFromGuests excluded), public read
  //   community/_players_auth  — full list, gated to authenticated readers
  const guestFit = fitToLimit(guest);
  const authFit = fitToLimit(all);

  await Promise.all([
    db.collection("community").doc("_players").set({
      v: 2,
      players: guestFit.list,
      count: guest.length,
      withStats,
      truncated: guestFit.truncated,
      bytes: guestFit.bytes,
      updatedAt: now,
    }),
    db.collection("community").doc("_players_auth").set({
      v: 2,
      players: authFit.list,
      count: all.length,
      withStats,
      truncated: authFit.truncated,
      bytes: authFit.bytes,
      updatedAt: now,
    }),
  ]);

  const corrected = await correctProfileCopies(db, profiles, usernames.docs, leaderboard.docs);

  return {
    total: all.length,
    guestCount: guest.length,
    withStats,
    corrected,
    guestWritten: guestFit.list.length,
    authWritten: authFit.list.length,
    guestTruncated: guestFit.truncated,
    authTruncated: authFit.truncated,
  };
}

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode");
  const token = url.searchParams.get("token");
  const requiredToken = process.env.AGGREGATOR_TOKEN;

  // Manual invocations (?mode=...) require the shared-secret token; scheduled
  // runs pass no mode and skip the check.
  if (mode && requiredToken && token !== requiredToken) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const result = await run();
    console.log("[community-aggregator] Done:", JSON.stringify(result));
    return new Response(JSON.stringify({ ok: true, result }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    console.error("[community-aggregator] Fatal:", err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }
}

// Every 12 hours. Manual full runs available via ?mode=full&token=.
export const config: Config = {
  schedule: "0 */12 * * *",
};
