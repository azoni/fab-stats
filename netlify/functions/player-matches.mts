/**
 * Match histories for the public pages: profiles, teams, leagues and hero
 * linking between two players after an import.
 *
 * Match records hold more than others should see (opponents' names and GEM IDs,
 * private notes), and Firestore rules can only release whole documents. So the
 * rules keep the records to their owner, and this function hands out the public
 * part of them (src/lib/public-matches.ts).
 *
 *   POST { players: [{ uid, from?, to? }] }   (at most 20; sign-in token optional)
 *   →    { fields, players: { [uid]: rows }, named, closed, later }
 *
 * `closed` lists players this viewer may not see. `later` lists players left out
 * to keep the answer below the size limit; the reader asks for them again.
 *
 *   POST { versus: uid }   (signed in)
 *   →    { record, common }
 *
 * The signed-in player compared with another one, for the Versus page. It names
 * only opponents the signed-in player has met themselves (src/lib/versus.ts).
 */
import type { Config } from "@netlify/functions";
import type { Firestore, Query } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin.ts";
import { verifyFirebaseToken, type FirebaseAuthResult } from "./verify-auth.ts";
import { PlayerAccess, getNamedPlayers } from "./lib/player-access.ts";
import type { MatchRecord, UserProfile } from "../../src/types/index.ts";
import {
  MAX_PLAYERS_PER_REQUEST,
  PUBLIC_MATCH_FIELDS,
  toPublicMatches,
  toPublicRows,
  type PlayerMatchesRequest,
  type PlayerMatchesResponse,
  type PublicMatchRow,
} from "../../src/lib/public-matches.ts";
import { commonOpponents, headToHead, type VersusPlayer, type VersusResponse } from "../../src/lib/versus.ts";

// Netlify refuses answers above 6 MB; stop adding players well before that.
const SIZE_LIMIT = 4_000_000;
const TIME_LIMIT = 15_000;
const AT_ONCE = 10;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });
}

const isUid = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function parseRequest(body: unknown): PlayerMatchesRequest[] | null {
  const list = (body as { players?: unknown } | null)?.players;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_PLAYERS_PER_REQUEST) return null;
  const byUid = new Map<string, PlayerMatchesRequest>();
  for (const item of list as Record<string, unknown>[]) {
    if (!item || !isUid(item.uid)) return null;
    if (item.from !== undefined && !isDate(item.from)) return null;
    if (item.to !== undefined && !isDate(item.to)) return null;
    byUid.set(item.uid, { uid: item.uid, from: item.from as string | undefined, to: item.to as string | undefined });
  }
  return [...byUid.values()];
}

async function loadMatches(db: Firestore, { uid, from, to }: PlayerMatchesRequest): Promise<MatchRecord[]> {
  let q: Query = db.collection("users").doc(uid).collection("matches");
  if (from || to) {
    if (from) q = q.where("date", ">=", from);
    if (to) q = q.where("date", "<=", to);
  } else {
    q = q.orderBy("createdAt", "desc");
  }
  const snap = await q.select(...PUBLIC_MATCH_FIELDS.filter((f) => f !== "id"), "opponentGemId").get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
}

async function versus(viewer: FirebaseAuthResult, uid: string): Promise<VersusResponse> {
  const db = getAdminDb();
  const opponentFields = ["date", "result", "opponentName", "opponentGemId"];
  const history = async (of: string) =>
    (await db.collection("users").doc(of).collection("matches").orderBy("createdAt", "desc").select(...opponentFields).get())
      .docs.map((d) => d.data() as MatchRecord);

  const [me, them] = (await db.getAll(db.doc(`users/${viewer.uid}/profile/main`), db.doc(`users/${uid}/profile/main`))).map(
    (d) => d.data() as UserProfile | undefined
  );
  const open = await new PlayerAccess(db, viewer).maySee(uid, them);
  const [mine, theirs] = await Promise.all([history(viewer.uid), open ? history(uid) : []]);
  const who = (p: UserProfile | undefined): VersusPlayer => p ?? {};
  return { record: headToHead(mine, theirs, who(me), open ? who(them) : {}), common: commonOpponents(mine, theirs) };
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: { versus?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  // Guests may read public profiles. A token that doesn't check out is an error,
  // not a guest: a signed-in player would otherwise see profiles as closed.
  const viewer = await verifyFirebaseToken(req);
  if (!viewer && req.headers.has("authorization")) return json({ error: "Please sign in again." }, 401);

  if (body?.versus !== undefined) {
    if (!viewer) return json({ error: "Sign in required." }, 401);
    if (!isUid(body.versus) || body.versus === viewer.uid) return json({ error: "Expected another player." }, 400);
    try {
      return json(await versus(viewer, body.versus));
    } catch (err) {
      console.error("[player-matches] versus", err);
      return json({ error: "Couldn't compare the players." }, 500);
    }
  }

  const players = parseRequest(body);
  if (!players) return json({ error: "Expected 1 to 20 players." }, 400);

  try {
    const started = Date.now();
    const db = getAdminDb();
    const access = new PlayerAccess(db, viewer);
    const [profiles, namedPlayers] = await Promise.all([
      db.getAll(...players.map((p) => db.doc(`users/${p.uid}/profile/main`)), {
        fieldMask: ["isPublic", "profileVisibility", "hideFromGuests"],
      }),
      getNamedPlayers(db),
    ]);

    const out: Record<string, PublicMatchRow[]> = {};
    const named = new Set<string>();
    const closed: string[] = [];
    const later: string[] = [];
    let size = 0;

    const open: PlayerMatchesRequest[] = [];
    await Promise.all(
      players.map(async (p, i) => {
        if (await access.maySee(p.uid, profiles[i].data() as UserProfile | undefined)) open.push(p);
        else closed.push(p.uid);
      })
    );

    for (let i = 0; i < open.length; i += AT_ONCE) {
      const batch = open.slice(i, i + AT_ONCE);
      if (i > 0 && (size > SIZE_LIMIT || Date.now() - started > TIME_LIMIT)) {
        later.push(...open.slice(i).map((p) => p.uid));
        break;
      }
      const loaded = await Promise.all(batch.map((p) => loadMatches(db, p)));
      batch.forEach((p, k) => {
        const view = toPublicMatches(loaded[k], namedPlayers);
        const rows = toPublicRows(view.matches);
        const bytes = Buffer.byteLength(JSON.stringify(rows));
        if (Object.keys(out).length > 0 && size + bytes > SIZE_LIMIT) {
          later.push(p.uid);
          return;
        }
        size += bytes;
        out[p.uid] = rows;
        view.named.forEach((name) => named.add(name));
      });
    }

    const answer: PlayerMatchesResponse = {
      fields: [...PUBLIC_MATCH_FIELDS],
      players: out,
      named: [...named],
      closed,
      later,
    };
    return json(answer);
  } catch (err) {
    console.error("[player-matches]", err);
    return json({ error: "Couldn't load the matches." }, 500);
  }
}

export const config: Config = {
  path: "/api/player-matches",
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
