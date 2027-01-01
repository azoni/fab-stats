/**
 * What has the signed-in player played since their last import? Their opponents' records know.
 *
 *   POST, signed in   →   { missing: { since, events, matches } }, or { missing: null }
 *
 * The GEM ID is the one in their profile. It can have a wrong digit, so there's only an answer if
 * one of their own matches is in an opponent's list as well. Who may hear about which records is
 * decided in the same place as for known-matches.mts (lib/opponents-records.ts).
 */
import type { Config, Context } from "@netlify/functions";
import { FieldValue, type DocumentSnapshot, type Firestore } from "firebase-admin/firestore";
import { readGemId } from "../../src/lib/known-matches.ts";
import { importedUntil, missingEvents, type MissingEvents } from "../../src/lib/missing-events.ts";
import { visitDay } from "../../src/lib/wrapped-link.ts";
import { getAdminDb } from "./firebase-admin.ts";
import { eventOf, recordsAgainst, text } from "./lib/opponents-records.ts";
import type { Viewer } from "./lib/player-access.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** So many of their newest matches show up to which day they have imported, and that the GEM ID is theirs */
const NEWEST = 100;

const ownMatches = (docs: DocumentSnapshot[]) =>
  docs.map((doc) => ({ ...eventOf(doc), opponentGemId: text(doc.get("opponentGemId")) }));

async function lookUp(db: Firestore, player: Viewer): Promise<MissingEvents | null> {
  const account = db.doc(`users/${player.uid}`);
  const newestIn = (list: string) => account.collection(list).orderBy("date", "desc").limit(NEWEST).get();
  const [profile, here, deleted] = await Promise.all([
    account.collection("profile").doc("main").get(),
    newestIn("matches"),
    newestIn("deletedMatches"),
  ]);
  const own = ownMatches(here.docs);
  // Clearing the whole list puts everything there as well, and that's no decision about an event
  const onPurpose = ownMatches(deleted.docs.filter((doc) => /-delete$/.test(text(doc.get("via")))));
  const gemId = readGemId(text(profile.get("gemId")));
  if (!gemId || !importedUntil(own)) return null;
  const records = await recordsAgainst(db, gemId, player, own.at(-1)?.date);
  return records && missingEvents(records, own, onPurpose);
}

/** How often that's asked and how often something is missing, per day. Not by whom. */
const count = (db: Firestore, missing: MissingEvents | null) =>
  db
    .doc("analytics/missingEvents")
    .set(
      { [visitDay(new Date())]: { asked: FieldValue.increment(1), missing: FieldValue.increment(missing ? 1 : 0) } },
      { merge: true },
    );

export default async function handler(req: Request, { deploy }: Context): Promise<Response> {
  try {
    const player = await verifyFirebaseToken(req);
    if (!player) return json({ error: "Sign in first." }, 401);
    const db = getAdminDb();
    const missing = await lookUp(db, player);
    // A preview of the site has the same database, and there we only try things out
    if (deploy.published) await count(db, missing).catch((error) => console.error("[missing-events] count", error));
    return json({ missing });
  } catch (error) {
    console.error("[missing-events]", error);
    return json({ error: "Couldn't look that up." }, 500);
  }
}

export const config: Config = {
  path: "/api/missing-events",
  method: "POST",
  // The home page asks once a day, and after an import. Enough for a hall full of players.
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
