/**
 * Server-persisted daily-game activity: which UTC dates a user completed at
 * least one game on. Backs the cross-game day streak and the calendar on
 * /games, so that both are the same on every device.
 *
 * Doc: users/{uid}/gameActivity/main → { dates: { "2026-08-31": true, ... } }
 * Topped up from what the browser knows (streak.ts) whenever a game is over
 * and on the games page.
 */
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { playedDays, rememberDays } from "@/lib/games/streak";

function activityDoc(uid: string) {
  return doc(db, "users", uid, "gameActivity", "main");
}

// NOTE: there is deliberately no "mark today played" helper. Play dates are
// derived from each puzzle's localStorage completion key (mergeLocalDatesToServer),
// so a game started before UTC midnight and finished after it credits the
// puzzle's own day — a completion-time stamp would credit a phantom second day.

/** All played dates recorded server-side, ascending. */
export async function loadPlayedDates(uid: string): Promise<string[]> {
  try {
    const snap = await getDoc(activityDoc(uid));
    if (!snap.exists()) return [];
    const dates = (snap.data().dates ?? {}) as Record<string, unknown>;
    return Object.keys(dates)
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
  } catch {
    return [];
  }
}

/**
 * Brings the days of this browser and those on the server together, and returns all of them. Skips the
 * write when the server already covers everything local knows.
 */
export async function mergeLocalDatesToServer(uid: string): Promise<string[]> {
  const local = playedDays(uid);
  const server = await loadPlayedDates(uid);
  const serverSet = new Set(server);
  const missing = local.filter((d) => !serverSet.has(d));
  if (missing.length > 0) {
    const patch: Record<string, boolean> = {};
    for (const d of missing) patch[d] = true;
    await setDoc(
      activityDoc(uid),
      { dates: patch, updatedAt: new Date().toISOString() },
      { merge: true },
    ).catch(() => {});
  }
  const all = [...new Set([...server, ...local])].sort();
  // The home page shows the streak without asking the server
  rememberDays(all, uid);
  return all;
}
