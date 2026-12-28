import { doc, getDoc, getDocFromCache } from "firebase/firestore";
import { db } from "./firebase";

/** A piece of a scheduled snapshot: community/<name>_<i>. */
interface Shard {
  updatedAt: string;
  /** JSON array of rows */
  data: string;
}

function rowsOf<T>(shard: Shard | undefined, updatedAt: string): T[] | null {
  if (shard?.updatedAt !== updatedAt) return null;
  try {
    const rows: unknown = JSON.parse(shard.data);
    return Array.isArray(rows) ? (rows as T[]) : null;
  } catch {
    return null;
  }
}

/**
 * The rows of one shard, or null when it is missing or from another publish than
 * the manifest names. Served from the Firestore SDK's persistent IndexedDB cache
 * when that copy is still current, so a reload or new tab doesn't download the
 * snapshot again.
 */
export async function readShardRows<T>(id: string, updatedAt: string): Promise<T[] | null> {
  const ref = doc(db, "community", id);
  try {
    const cached = rowsOf<T>((await getDocFromCache(ref)).data() as Shard | undefined, updatedAt);
    if (cached) return cached;
  } catch {
    /* nothing cached (or persistence unavailable) — read from the server */
  }
  return rowsOf<T>((await getDoc(ref)).data() as Shard | undefined, updatedAt);
}
