/**
 * What the site knows about somebody who never imported anything: the matches their opponents
 * brought in. Newcomers ask for it on the import page.
 *
 *   POST { gemId }   (sign-in token optional)
 *   →    { known }, or { known: null } if there is nothing to tell
 *
 * Anybody can type in anybody's GEM ID. So the answer is totals that name nobody, and they count
 * only the records of players whose profile the one who asks may see. If the GEM ID belongs to a
 * player who hides theirs, or to somebody who asked us to be left out, the answer is the same as
 * for an unknown one.
 */
import type { Config, Context } from "@netlify/functions";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { readGemId, sumUp, type KnownMatches, type OpponentsRecord } from "../../src/lib/known-matches.ts";
import { visitDay } from "../../src/lib/wrapped-link.ts";
import type { UserProfile } from "../../src/types/index.ts";
import { getAdminDb } from "./firebase-admin.ts";
import { PlayerAccess, type Viewer } from "./lib/player-access.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";

/** More than anybody has. It only keeps a strange number from reading half the database. */
const MOST = 3000;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** PREVIEW ONLY. Without the index the database can't look through all players at once, so this asks
 *  them one after another. It comes out before the change goes live. */
async function recordsAgainst(db: Firestore, gemId: string) {
  const fields = ["date", "result", "notes"];
  try {
    return await db.collectionGroup("matches").where("opponentGemId", "==", gemId).select(...fields).limit(MOST).get();
  } catch (error) {
    if ((error as { code?: number }).code !== 9) throw error;
  }
  const players = (await db.collection("leaderboard").where("isPublic", "==", true).select().get()).docs;
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 400 }, async () => {
      while (next < players.length) {
        const list = db.collection("users").doc(players[next++].id).collection("matches");
        docs.push(...(await list.where("opponentGemId", "==", gemId).select(...fields).get()).docs);
      }
    }),
  );
  return { docs, empty: docs.length === 0 };
}

async function lookUp(db: Firestore, gemId: string, asking: Promise<Viewer | null>): Promise<KnownMatches | null> {
  const [viewer, account, leftOut, found] = await Promise.all([
    asking,
    db.doc(`gemIds/${gemId}`).get(),
    db.doc(`unlistedGemIds/${gemId}`).get(),
    recordsAgainst(db, gemId),
  ]);
  if (leftOut.exists || found.empty) return null;

  const own = account.get("userId") as string | undefined;
  const records = found.docs.map((d) => ({ ...d.data(), by: d.ref.parent.parent?.id }) as OpponentsRecord);
  const players = [...new Set([...records.map((r) => r.by), ...(own ? [own] : [])])];
  const profiles = await db.getAll(...players.map((uid) => db.doc(`users/${uid}/profile/main`)), {
    fieldMask: ["isPublic", "profileVisibility", "hideFromGuests"],
  });
  const access = new PlayerAccess(db, viewer);
  const open = new Set<string>();
  await Promise.all(
    players.map(async (uid, i) => {
      if (await access.maySee(uid, profiles[i].data() as UserProfile | undefined)) open.add(uid);
    }),
  );
  if (own && !open.has(own)) return null;
  return sumUp(records.filter((r) => open.has(r.by) && r.by !== own));
}

/** How often that's asked and how often there is an answer, per day. Not by whom, nor for which number. */
const count = (db: Firestore, known: KnownMatches | null) =>
  db
    .doc("analytics/knownMatches")
    .set(
      { [visitDay(new Date())]: { asked: FieldValue.increment(1), known: FieldValue.increment(known ? 1 : 0) } },
      { merge: true },
    );

export default async function handler(req: Request, { deploy }: Context): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { gemId?: unknown } | null;
  const gemId = typeof body?.gemId === "string" ? readGemId(body.gemId) : null;
  if (!gemId) return json({ error: "That's not a GEM ID." }, 400);
  try {
    const db = getAdminDb();
    const known = await lookUp(db, gemId, verifyFirebaseToken(req));
    // A preview of the site has the same database, and there we only try things out
    if (deploy.published) await count(db, known).catch((error) => console.error("[known-matches] count", error));
    return json({ known });
  } catch (error) {
    console.error("[known-matches]", error);
    return json({ error: "Couldn't look that up." }, 500);
  }
}

export const config: Config = {
  path: "/api/known-matches",
  method: "POST",
  // Enough for a store full of people in the same network, too slow for trying out numbers
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
