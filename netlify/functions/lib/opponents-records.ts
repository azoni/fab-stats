/**
 * What a player's opponents have recorded against them: matches/opponentGemId of everybody, over the
 * collection group index in firestore.indexes.json. Here it's decided what of it somebody may hear
 * about, for everything that asks: known-matches.mts and missing-events.mts.
 */
import type { DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import type { EventRecord } from "../../../src/lib/missing-events.ts";
import type { UserProfile } from "../../../src/types/index.ts";
import { PlayerAccess, type Viewer } from "./player-access.ts";

/** More than anybody has. It only keeps a strange number from reading half the database. */
const MOST = 3000;

/** Players' browsers write the records, so anything can stand in them. */
export const text = (x: unknown) => (typeof x === "string" ? x : "");

/** The account a match or a profile belongs to: users/<account>/matches/…, users/<account>/profile/main */
const accountOf = (doc: DocumentSnapshot) => doc.ref.parent.parent?.id ?? "";

const accountsWith = (db: Firestore, gemId: string) =>
  db.collectionGroup("profile").where("gemId", "==", gemId).select().get();

const matchesAgainst = (db: Firestore, gemId: string) =>
  db
    .collectionGroup("matches")
    .where("opponentGemId", "==", gemId)
    .select("date", "result", "notes", "gemEventId", "dateGuessed", "createdAt")
    .limit(MOST)
    .get();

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

/** What a stored match says about its event */
export const eventOf = (doc: DocumentSnapshot) => ({
  date: text(doc.get("date")),
  notes: text(doc.get("notes")),
  gemEventId: text(doc.get("gemEventId")),
  dateGuessed: doc.get("dateGuessed") === true || undefined,
  createdAt: text(doc.get("createdAt")),
});

/**
 * The records of players whose profile the one who asks may see, of all days or `from` one on.
 * Null if the GEM ID is saved in a profile that they may not see, or belongs to somebody who asked
 * us to be left out.
 */
export async function recordsAgainst(
  db: Firestore,
  gemId: string,
  asking: Viewer | null | Promise<Viewer | null>,
  from = "",
): Promise<EventRecord[] | null> {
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

  const docs = (await matchesAgainst(db, gemId)).docs.filter((doc) => text(doc.get("date")) >= from);
  const recorders = new Set(docs.map(accountOf).filter((uid) => uid && !own.has(uid)));
  const open = await openProfiles(db, access, recorders);
  return docs.flatMap((doc) => {
    const by = open.get(accountOf(doc));
    // Somebody with two accounts is one opponent
    return by ? [{ by: text(by.gemId) || accountOf(doc), result: text(doc.get("result")), ...eventOf(doc) }] : [];
  });
}
