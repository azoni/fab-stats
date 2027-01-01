/**
 * What the site knows about somebody who never imported anything: the matches their opponents
 * brought in. Newcomers ask for it on the import page.
 *
 *   POST { gemId }   (sign-in token optional)
 *   →    { known }, or { known: null } if there is nothing to tell
 *
 * Anybody can type in anybody's GEM ID. So the answer is totals that name nobody, and they count
 * only the records of players whose profile the one who asks may see. If the GEM ID itself is saved
 * in a profile that they may not see, or belongs to somebody who asked us to be left out, the answer
 * is the same as for an unknown one.
 */
import type { Config, Context } from "@netlify/functions";
import { FieldValue, type DocumentSnapshot, type Firestore } from "firebase-admin/firestore";
import { readGemId, sumUp, type KnownMatches } from "../../src/lib/known-matches.ts";
import { visitDay } from "../../src/lib/wrapped-link.ts";
import type { UserProfile } from "../../src/types/index.ts";
import { getAdminDb } from "./firebase-admin.ts";
import { PlayerAccess, type Viewer } from "./lib/player-access.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";

/** More than anybody has. It only keeps a strange number from reading half the database. */
const MOST = 3000;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Players' browsers write the records, so anything can stand in them. */
const text = (x: unknown) => (typeof x === "string" ? x : "");

/** The account a match or a profile belongs to: users/<account>/matches/…, users/<account>/profile/main */
const accountOf = (doc: DocumentSnapshot) => doc.ref.parent.parent?.id ?? "";

/** PREVIEW ONLY, for as long as the database has no index for this. It comes out before the change goes live. */
const withoutIndex = (error: unknown) => {
  if ((error as { code?: number }).code !== 9) throw error;
  return null;
};

/** PREVIEW ONLY: reads all profiles if there is no index. */
async function accountsWith(db: Firestore, gemId: string) {
  const profiles = db.collectionGroup("profile");
  const found = await profiles.where("gemId", "==", gemId).select().get().catch(withoutIndex);
  return found ?? { docs: (await profiles.select("gemId").get()).docs.filter((d) => d.get("gemId") === gemId) };
}

/** PREVIEW ONLY: asks the public players one after another if there is no index. */
async function recordsAgainst(db: Firestore, gemId: string) {
  const fields = ["date", "result", "notes"];
  const all = db.collectionGroup("matches").where("opponentGemId", "==", gemId);
  const found = await all
    .select(...fields)
    .limit(MOST)
    .get()
    .catch(withoutIndex);
  if (found) return found;
  const players = (await db.collection("leaderboard").where("isPublic", "==", true).select().get()).docs;
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 400 }, async () => {
      while (next < players.length) {
        const list = db.collection("users").doc(players[next++].id).collection("matches");
        docs.push(
          ...(
            await list
              .where("opponentGemId", "==", gemId)
              .select(...fields)
              .get()
          ).docs,
        );
      }
    }),
  );
  return { docs };
}

/** Of these accounts, the profiles that the one who asks may see. */
async function openProfiles(db: Firestore, access: PlayerAccess, accounts: Iterable<string>) {
  const open = new Map<string, UserProfile>();
  const uids = [...accounts];
  if (uids.length === 0) return open;
  const profiles = await db.getAll(...uids.map((uid) => db.doc(`users/${uid}/profile/main`)), {
    fieldMask: ["isPublic", "profileVisibility", "hideFromGuests", "gemId"],
  });
  await Promise.all(
    uids.map(async (uid, i) => {
      const profile = profiles[i].data() as UserProfile | undefined;
      if (profile && (await access.maySee(uid, profile))) open.set(uid, profile);
    }),
  );
  return open;
}

async function lookUp(db: Firestore, gemId: string, asking: Promise<Viewer | null>): Promise<KnownMatches | null> {
  // First whose number it is, and no match is read if there won't be an answer. `gemIds` has the
  // account that registered it last, which needn't be the only one that has it in its profile.
  const [viewer, leftOut, registered, saved] = await Promise.all([
    asking,
    db.doc(`unlistedGemIds/${gemId}`).get(),
    db.doc(`gemIds/${gemId}`).get(),
    accountsWith(db, gemId),
  ]);
  if (leftOut.exists) return null;
  const access = new PlayerAccess(db, viewer);
  const own = new Set([text(registered.get("userId")), ...saved.docs.map(accountOf)]);
  own.delete("");
  if ((await openProfiles(db, access, own)).size < own.size) return null;

  const { docs } = await recordsAgainst(db, gemId);
  const recorders = new Set(docs.map(accountOf).filter((uid) => uid && !own.has(uid)));
  const open = await openProfiles(db, access, recorders);
  return sumUp(
    docs.flatMap((d) => {
      const by = open.get(accountOf(d));
      if (!by) return [];
      // Somebody with two accounts is one opponent
      const who = text(by.gemId) || accountOf(d);
      const [date, notes, result] = ["date", "notes", "result"].map((field) => text(d.get(field)));
      return { by: who, date, notes, result };
    }),
  );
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
