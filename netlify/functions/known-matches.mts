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
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { readGemId, sumUp, type KnownMatches } from "../../src/lib/known-matches.ts";
import { visitDay } from "../../src/lib/wrapped-link.ts";
import { getAdminDb } from "./firebase-admin.ts";
import { recordsAgainst } from "./lib/opponents-records.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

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
    const known = sumUp((await recordsAgainst(db, gemId, verifyFirebaseToken(req))) ?? []);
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
