/** Where the links to players' Wrapped foils are kept, for wrapped-link.mts. One document is one
 *  link, with its picture. No rule names the collection, so only the server gets at it. */
import { createHash, randomInt } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import {
  cleanFoil,
  foilDescription,
  foilInvitation,
  foilTitle,
  isLinkId,
  jpegSize,
  LINK_PICTURE_SIZE,
  LINK_VISITS,
  pagePicture,
  usernameOf,
  visitDay,
  type SharedFoil,
  type SharedLink,
} from "../../../src/lib/wrapped-link";

export const LINKS = "wrappedLinks";

/** Count this up when the pictures look different: then the next visit makes new links. Apps keep
 *  the picture of a link for days, so a new one needs a new link. */
const LOOK = 1;
/** Every import changes the foil, and so do the imports of others: it says how the player compares.
 *  More links than this nobody needs. */
const MOST_LINKS = 200;
const LARGEST_PICTURE = 500_000;
const LONGEST_NAME = 50;
const CODES = 36 ** 6;

export type Saved = { id: string } | { error: string; status: number };

export async function saveLink(db: Firestore, uid: string, body: unknown): Promise<Saved> {
  const given = (body ?? {}) as { foil?: unknown; picture?: unknown };
  const foil = cleanFoil(given.foil);
  const picture = typeof given.picture === "string" ? Buffer.from(given.picture, "base64") : null;
  const size = picture && picture.length <= LARGEST_PICTURE ? jpegSize(picture) : null;
  if (!foil || size?.w !== LINK_PICTURE_SIZE.w || size.h !== LINK_PICTURE_SIZE.h)
    return { error: "That isn't a foil.", status: 400 };

  const [profile, links] = await Promise.all([
    db.doc(`users/${uid}/profile/main`).get(),
    db.collection(LINKS).where("uid", "==", uid).select("key").get(),
  ]);
  const username = profile.get("username");
  if (typeof username !== "string") return { error: "There is no profile yet.", status: 403 };
  // The player's own name, whatever the browser says
  foil.name = String(profile.get("displayName") || username).slice(0, LONGEST_NAME);

  // The same foil keeps its link
  const key = createHash("sha256")
    .update(JSON.stringify([LOOK, foil]))
    .digest("hex");
  const same = links.docs.find((link) => link.get("key") === key);
  if (same) return { id: same.id };
  if (links.size >= MOST_LINKS) return { error: "Too many links.", status: 429 };

  // Nobody can guess the code, so a link is only known to those who got it
  const id = `${username.toLowerCase()}-${randomInt(CODES).toString(36).padStart(6, "0")}`;
  if (!isLinkId(id)) return { error: "This name doesn't work in a link.", status: 400 };
  await db.collection(LINKS).doc(id).create({ uid, key, foil, picture, createdAt: new Date().toISOString() });
  return { id };
}

export async function readLink(db: Firestore, id: string): Promise<SharedLink | null> {
  if (!isLinkId(id)) return null;
  const [link] = await db.getAll(db.collection(LINKS).doc(id), { fieldMask: ["foil"] });
  const foil = link.get("foil") as SharedFoil | undefined;
  if (!foil) return null;
  return {
    foil,
    title: foilTitle(foil),
    description: foilDescription(foil),
    invitation: foilInvitation(foil),
    picture: pagePicture(id),
  };
}

export async function readPicture(db: Firestore, id: string): Promise<Uint8Array | null> {
  if (!isLinkId(id)) return null;
  const link = await db.collection(LINKS).doc(id).get();
  return (link.get("picture") as Uint8Array | undefined) ?? null;
}

/** Under this name Netlify's cache keeps what it has of a player's links */
export const cacheTag = (id: string) => `wrapped-${usernameOf(id)}`;

/** Takes answers out of Netlify's cache before their time. Netlify gives the key to each of its functions. */
export async function forgetAnswers(tags: string[]): Promise<void> {
  const answer = await fetch("https://api.netlify.com/api/v1/purge", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.NETLIFY_PURGE_API_TOKEN}` },
    body: JSON.stringify({ site_id: process.env.SITE_ID, cache_tags: tags }),
    signal: AbortSignal.timeout(5000),
  });
  if (!answer.ok) throw new Error(`Netlify's cache answered ${answer.status}`);
}

/** All links of a player, also where they are cached */
export async function removeLinks(db: Firestore, uid: string, forget = forgetAnswers): Promise<number> {
  const { docs } = await db.collection(LINKS).where("uid", "==", uid).select().get();
  await Promise.all(docs.map((link) => link.ref.delete()));
  // The links are gone either way. What the cache can't be told to forget, it forgets within a day.
  if (docs.length > 0)
    await forget([...new Set(docs.map((link) => cacheTag(link.id)))]).catch((error) =>
      console.error("[wrapped-links] still cached", error),
    );
  return docs.length;
}

/** Apps that look at a link for its preview, and search engines. Few of them get as far as asking. */
const MACHINE = /bot|crawl|spider|preview|externalhit|headless/i;

/** One more visit on this day. Neither who it was nor whose link it was is kept. */
export async function countVisit(db: Firestore, browser: string | null, now = new Date()): Promise<boolean> {
  if (!browser || MACHINE.test(browser)) return false;
  await db.doc(LINK_VISITS).set({ [visitDay(now)]: FieldValue.increment(1) }, { merge: true });
  return true;
}
