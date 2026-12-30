/**
 * Links to players' Wrapped foils, /wrapped/<username>-<code>. In a chat or a post such a link shows
 * the foil by itself, and the page behind it shows the card and how to get one.
 *
 *   POST { foil, picture }     signed in, the picture as a JPEG in base64   → { id }
 *   GET  ?id=<id>              → { foil, title, description }
 *   GET  /og/wrapped/<id>.jpg  → the picture
 *   DELETE                     signed in → { removed }: all links of this player
 *   GET                        → nothing. It wakes the function up before somebody needs it.
 */
import { askedFor } from "../../src/lib/wrapped-link.ts";
import { getAdminDb } from "./firebase-admin.ts";
import { readLink, readPicture, removeLinks, saveLink } from "./lib/wrapped-links.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";

/** Not for long, so a link that was taken down is gone soon */
const KEEP = { "cache-control": "public, max-age=300", "netlify-cdn-cache-control": "public, max-age=3600" };
const NEVER_KEEP = { "cache-control": "private, no-store" };

const json = (body: unknown, status = 200, headers: Record<string, string> = NEVER_KEEP) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

async function read(url: URL): Promise<Response> {
  const { id, picture } = askedFor(url);
  if (!id) return new Response(null, { status: 204, headers: NEVER_KEEP });
  if (picture) {
    const jpeg = await readPicture(getAdminDb(), id);
    if (!jpeg) return json({ error: "Not found" }, 404);
    return new Response(new Uint8Array(jpeg), { headers: { "content-type": "image/jpeg", ...KEEP } });
  }
  const link = await readLink(getAdminDb(), id);
  return link ? json(link, 200, KEEP) : json({ error: "Not found" }, 404);
}

export default async function handler(req: Request): Promise<Response> {
  try {
    if (req.method === "GET" || req.method === "HEAD") return await read(new URL(req.url));
    if (req.method !== "POST" && req.method !== "DELETE") return json({ error: "Method not allowed" }, 405);

    const player = await verifyFirebaseToken(req);
    if (!player) return json({ error: "Please sign in again." }, 401);
    if (req.method === "DELETE") return json({ removed: await removeLinks(getAdminDb(), player.uid) });

    const saved = await saveLink(getAdminDb(), player.uid, await req.json().catch(() => null));
    return "error" in saved ? json({ error: saved.error }, saved.status) : json(saved);
  } catch (error) {
    console.error("[wrapped-link]", error);
    return json({ error: "That didn't work. Please try again." }, 500);
  }
}
