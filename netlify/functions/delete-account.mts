/**
 * "Delete Account" in Settings: removes everything the site keeps about the
 * signed-in player (lib/account-deletion.ts) and then the sign-in itself.
 *
 *   POST with the player's own sign-in token → { deleted: true }
 *
 * Settings asks for the password or the Google account again right before, so
 * only a fresh sign-in is accepted: a forgotten open session can't delete anything.
 */
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { getAdminApp, getAdminDb } from "./firebase-admin.ts";
import { verifyFirebaseToken } from "./verify-auth.ts";
import { deleteAccountData } from "./lib/account-deletion.ts";
import { removeLinks } from "./lib/wrapped-links.ts";

const STORAGE_BUCKET = "fab-stats-fc757.firebasestorage.app";
const FRESH_SECONDS = 10 * 60;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "private, no-store" },
  });
}

async function removeFiles(prefix: string) {
  await getStorage(getAdminApp()).bucket(STORAGE_BUCKET).deleteFiles({ prefix, force: true });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const player = await verifyFirebaseToken(req);
  if (!player) return json({ error: "Please sign in again." }, 401);
  if (!player.signedInAt || Date.now() / 1000 - player.signedInAt > FRESH_SECONDS) {
    return json({ error: "Please confirm that it's you first." }, 403);
  }

  try {
    // First, because this also takes the foils out of the cache
    await removeLinks(getAdminDb(), player.uid);
    await deleteAccountData(getAdminDb(), player, removeFiles);
    await getAuth(getAdminApp()).deleteUser(player.uid);
    return json({ deleted: true });
  } catch (err) {
    console.error("[delete-account]", player.uid, err);
    return json({ error: "Not everything could be deleted. Please try again." }, 500);
  }
}
