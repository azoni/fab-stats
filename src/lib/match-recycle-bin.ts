/**
 * Match recycle bin (soft delete + restore).
 *
 * The destructive "clear all matches" flows (import "Clear & Import", the import
 * page's "Clear All Matches" button, and Settings → "Clear All Matches") used to
 * hard-delete every match with no way back — a user wiped their whole history
 * while only meaning to add a pasted event. These flows now route through
 * `softClearAllMatches`, which copies each match into
 * `users/{uid}/deletedMatches/{matchId}` (with restore metadata) BEFORE deleting
 * the live copy, and `restoreDeletedMatches` brings a batch back and rebuilds the
 * derived data (leaderboard, feed placements, opponent links, H2H).
 *
 * Single-match deletes and event deletes route through `softDeleteMatches`,
 * which gives the same backup-first guarantee to the targeted delete flows.
 *
 * Cleared matches are recoverable for RECYCLE_BIN_RETENTION_DAYS, then purged.
 *
 * Community-hero-matchups: softClearAllMatches decrements the shared `heroMatchups`
 * counters for the cleared matches (symmetric with per-match/per-event delete) and
 * tags each bin doc `communityDecremented: true`, so a restore re-increments exactly
 * that subset. Bin docs tagged `false` (e.g. a hypothetical delete path that never
 * decremented) are NOT re-incremented on restore — the logic below honours the flag.
 */
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  query,
  where,
  writeBatch,
  type DocumentSnapshot,
} from "firebase/firestore";
import { db } from "./firebase";
import { getMatchesByUserId } from "./firestore-storage";
import { matchFingerprint } from "./match-dedup";
import { forgetMatches } from "./match-store";
import { sent } from "./unsent";
import { removeLeaderboardEntry, updateLeaderboardEntry } from "./leaderboard";
import { linkMatchesWithOpponents } from "./match-linking";
import { computeH2HForUser } from "./h2h";
import { addMissingPlacements } from "./feed";
import { updateCommunityHeroMatchups, decrementCommunityHeroMatchups } from "./hero-matchups";
import type { MatchRecord, UserProfile } from "@/types";

export const RECYCLE_BIN_RETENTION_DAYS = 30;

/** Which destructive flow removed a match — drives restore's community-counter inverse. */
export type ClearOrigin = "clear-before-import" | "clear-all-import" | "clear-all-settings";

/** Targeted delete flows that also route through the bin (single match / whole event). */
export type DeleteOrigin = "single-delete" | "event-delete";

export interface DeletedMatchBatch {
  batchId: string;
  deletedAt: string;
  via: string;
  count: number;
}

/** Recycle-bin bookkeeping fields stripped back off a match when it's restored. */
const RESERVED_KEYS = new Set([
  "id",
  "originalId",
  "deletedAt",
  "deleteBatchId",
  "via",
  "communityDecremented",
]);

// Stay comfortably under Firestore's 500-op batch cap.
const BATCH_SIZE = 450;

function deletedMatchesCollection(userId: string) {
  return collection(db, "users", userId, "deletedMatches");
}
function matchesCollection(userId: string) {
  return collection(db, "users", userId, "matches");
}

async function commitInChunks<T>(items: T[], apply: (batch: ReturnType<typeof writeBatch>, item: T) => void) {
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + BATCH_SIZE)) apply(batch, item);
    await sent(batch.commit());
  }
}

/**
 * Copies stored matches into the recycle bin with restore metadata, THEN deletes
 * them. The copy runs first and its failure propagates BEFORE any delete, so a
 * denied/failed backup never loses data (worst case: nothing is deleted).
 *
 * Everything here reads from the server or fails: without a connection getDocs()
 * answers with what this device has kept, and the rest would be missed.
 */
async function moveToBin(
  userId: string,
  docs: DocumentSnapshot[],
  via: ClearOrigin | DeleteOrigin,
): Promise<{ batchId: string; count: number }> {
  if (docs.length === 0) return { batchId: "", count: 0 };
  const batchId = new Date().toISOString();

  await commitInChunks(docs, (batch, d) => {
    batch.set(doc(deletedMatchesCollection(userId), d.id), {
      ...d.data(),
      originalId: d.id,
      deletedAt: batchId,
      deleteBatchId: batchId,
      via,
      communityDecremented: true,
    });
  });
  // Each group leaves the community's numbers as soon as it is gone, because its copies say
  // so and a restore adds them again. Best-effort.
  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const group = docs.slice(i, i + BATCH_SIZE);
    await commitInChunks(group, (batch, d) => batch.delete(d.ref));
    const matches = group.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
    await decrementCommunityHeroMatchups(userId, matches).catch(() => {});
  }

  return { batchId, count: docs.length };
}

/** Soft "clear all matches": every live match goes to the bin. */
export async function softClearAllMatches(
  userId: string,
  via: ClearOrigin,
): Promise<{ batchId: string; count: number }> {
  const snap = await getDocsFromServer(matchesCollection(userId));
  if (snap.empty) return { batchId: "", count: 0 };

  let moved: { batchId: string; count: number };
  try {
    moved = await moveToBin(userId, snap.docs, via);
  } finally {
    forgetMatches(userId);
  }
  // Without matches there's nothing to rank
  await removeLeaderboardEntry(userId).catch(() => {});
  return moved;
}

/**
 * Soft-delete a specific set of matches (one match, or a whole event's worth).
 * Reads them itself: what a page shows can be older than what is stored, and nothing
 * may be deleted without a copy.
 */
export async function softDeleteMatches(
  userId: string,
  matchIds: string[],
  via: DeleteOrigin,
): Promise<{ batchId: string; count: number }> {
  const found = await Promise.all(matchIds.map((id) => getDocFromServer(doc(matchesCollection(userId), id))));
  return moveToBin(userId, found.filter((d) => d.exists()), via);
}

/** The matches in the bin, or those deleted after `since` (an ISO time). The updates from GEM leave
 *  them out: the player took them off on purpose. */
export async function getDeletedMatches(userId: string, since = ""): Promise<MatchRecord[]> {
  const snap = await getDocsFromServer(query(deletedMatchesCollection(userId), where("deletedAt", ">", since)));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
}

/** Group the recycle bin into restorable batches, newest first. */
export async function listDeletedMatchBatches(userId: string): Promise<DeletedMatchBatch[]> {
  const snap = await getDocs(deletedMatchesCollection(userId));
  const byBatch = new Map<string, DeletedMatchBatch>();
  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>;
    const batchId = typeof data.deleteBatchId === "string" ? data.deleteBatchId : "legacy";
    const deletedAt = typeof data.deletedAt === "string" ? data.deletedAt : batchId;
    const via = typeof data.via === "string" ? data.via : "";
    const existing = byBatch.get(batchId);
    if (existing) existing.count += 1;
    else byBatch.set(batchId, { batchId, deletedAt, via, count: 1 });
  }
  return [...byBatch.values()].sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
}

/**
 * Restore soft-deleted matches (a single batch, or the whole bin if no batchId).
 * Skips a bin match only when a live match still covers it (e.g. it was re-imported
 * after the clear) — counted as a multiset so distinct matches sharing a lossy
 * fingerprint are never collapsed — so a restore neither duplicates nor loses a
 * match. Rebuilds derived data from the full post-restore match set.
 */
export async function restoreDeletedMatches(
  userId: string,
  profile: UserProfile | null,
  batchId?: string,
): Promise<{ restored: number; skipped: number }> {
  const snap = await getDocsFromServer(deletedMatchesCollection(userId));
  const docs = snap.docs.filter(
    (d) => !batchId || (d.data() as { deleteBatchId?: string }).deleteBatchId === batchId,
  );
  if (docs.length === 0) return { restored: 0, skipped: 0 };

  // Dedup against what's currently live so a re-import + restore can't double up.
  // matchFingerprint is lossy (it ignores hero/turn), so two DISTINCT matches can
  // share one — we must NOT collapse them. Track live fingerprints as a COUNT
  // (multiset): a bin doc is skipped only when an actual live match still "covers"
  // it (e.g. it was re-imported after the clear); each skip consumes one live slot.
  // Siblings that merely share a fingerprint are all restored under their own ids.
  // The key also includes heroPlayed: with targeted deletes in the bin, a live
  // same-day same-opponent match with a DIFFERENT hero must not "cover" the
  // deleted one (it's a distinct match, and skipping would drop it).
  // A match that is still live under its own id was never deleted (its copy is from a
  // clear that stopped halfway): it stays as it is now, and covers no other.
  const live = await getDocsFromServer(matchesCollection(userId));
  const current = live.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
  const originalIdOf = (d: (typeof docs)[number]) => {
    const id = (d.data() as { originalId?: unknown }).originalId;
    return typeof id === "string" ? id : d.id;
  };
  const inBin = new Set(docs.map(originalIdOf));
  const stillLive = new Set(current.map((m) => m.id).filter((id) => inBin.has(id)));
  const liveKey = (m: { date?: unknown; opponentName?: unknown; notes?: unknown; result?: unknown; heroPlayed?: unknown }) =>
    `${matchFingerprint({
      date: m.date as string,
      opponentName: m.opponentName as string | undefined,
      notes: m.notes as string | undefined,
      result: m.result as string,
    })}|${(m.heroPlayed as string) || ""}`;
  const liveFpCount = new Map<string, number>();
  for (const m of current) {
    if (stillLive.has(m.id)) continue;
    const fp = liveKey(m);
    liveFpCount.set(fp, (liveFpCount.get(fp) ?? 0) + 1);
  }

  const toRestore: { id: string; binRef: ReturnType<typeof doc>; data: Record<string, unknown> }[] = [];
  const communityToReincrement: MatchRecord[] = [];
  let skipped = 0;

  for (const d of docs) {
    const raw = d.data() as Record<string, unknown>;
    const originalId = originalIdOf(d);
    if (stillLive.has(originalId)) {
      skipped += 1;
      continue;
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!RESERVED_KEYS.has(k)) clean[k] = v;
    }
    const fp = liveKey(clean);
    const covered = liveFpCount.get(fp) ?? 0;
    if (covered > 0) {
      // A distinct live match already represents this one — consume the slot, skip.
      liveFpCount.set(fp, covered - 1);
      skipped += 1;
      continue;
    }
    toRestore.push({ id: originalId, binRef: d.ref, data: clean });
    if (raw.communityDecremented === true) {
      communityToReincrement.push({ ...clean, id: originalId } as unknown as MatchRecord);
    }
  }

  // 1) Write the matches back under their original ids.
  try {
    await commitInChunks(toRestore, (batch, r) => batch.set(doc(matchesCollection(userId), r.id), r.data));
  } finally {
    forgetMatches(userId);
  }

  // 2) Drop ONLY the restored docs from the bin. Skipped-as-covered docs stay:
  //    with targeted deletes in the mix, "covered" can be a false positive for a
  //    near-identical distinct match, and purging would destroy the only copy
  //    inside the 30-day window. Leftovers age out via the normal purge.
  await commitInChunks(toRestore, (batch, r) => batch.delete(r.binRef));

  // 3) Rebuild derived data from the full restored set. All best-effort — a
  //    recompute miss self-heals on the next import/app-load recompute.
  if (toRestore.length > 0) {
    const full = await getMatchesByUserId(userId);
    if (profile) {
      await updateLeaderboardEntry(profile, full).catch(() => {});
      await addMissingPlacements(profile, full).catch(() => {});
    }
    await linkMatchesWithOpponents(userId, full).catch(() => {});
    await computeH2HForUser(userId, full).catch(() => {});
    // Re-increment community counters only for restored matches whose delete
    // decremented them (communityDecremented:true). Matches skipped as already-live
    // are excluded — their live twin is still counted. increment(); fire once.
    if (communityToReincrement.length > 0) {
      await updateCommunityHeroMatchups(userId, communityToReincrement).catch(() => {});
    }
  }

  return { restored: toRestore.length, skipped };
}

/** Permanently drop recycle-bin entries older than the retention window. */
export async function purgeExpiredDeletedMatches(
  userId: string,
  retentionDays = RECYCLE_BIN_RETENTION_DAYS,
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const snap = await getDocs(query(deletedMatchesCollection(userId), where("deletedAt", "<", cutoff)));
  if (snap.empty) return 0;
  await commitInChunks(snap.docs, (batch, d) => batch.delete(d.ref));
  return snap.docs.length;
}
