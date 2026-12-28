import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { readShardRows } from "./community-shards";
import {
  COMPACT_FORMAT_VERSION,
  fromCompactRow,
  type CompactManifest,
  type CompactRow,
} from "./leaderboard-compact-format";
import type { LeaderboardEntry } from "@/types";

/** Snapshot older than this means the compactor is not running — callers
 *  fall back to the raw scan rather than show stale ranks. */
const STALE_MS = 3 * 60 * 60_000;

/**
 * Read one tier of the compact leaderboard snapshot. Returns null when the
 * snapshot is absent, stale, torn (a shard from a different publish), or the
 * wrong format version — the caller then runs the raw collection scan.
 *
 * Reads: 1 manifest (always from the server, it is tiny) + one per shard that
 * isn't in the browser's cache yet.
 */
export async function readCompactLeaderboard(isAuthenticated: boolean): Promise<LeaderboardEntry[] | null> {
  const base = isAuthenticated ? "_lb_auth" : "_lb_guest";
  const manSnap = await getDoc(doc(db, "community", base));
  if (!manSnap.exists()) return null;
  const man = manSnap.data() as Partial<CompactManifest>;
  if (man.v !== COMPACT_FORMAT_VERSION || !man.shards || !Array.isArray(man.fields) || !man.updatedAt) return null;
  const age = Date.now() - Date.parse(man.touchedAt || man.updatedAt);
  if (!Number.isFinite(age) || age > STALE_MS) return null;

  const { fields, updatedAt } = man as CompactManifest;
  const shards = await Promise.all(
    Array.from({ length: man.shards }, (_, i) => readShardRows<CompactRow>(`${base}_${i}`, updatedAt)),
  );
  if (shards.some((rows) => !rows)) return null;
  return shards.flatMap((rows) => (rows ?? []).map((row) => fromCompactRow(fields, row)));
}
