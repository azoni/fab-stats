/**
 * Server-side import pipeline for auto-synced GEM matches.
 * Uses Firebase Admin SDK to write matches to Firestore.
 *
 * Core responsibilities:
 * - Find matches that are stored already (same check as every other import)
 * - Write the new ones, complete the stored ones
 * - Register GEM ID mapping
 * - Set a "needsRecompute" flag so the client triggers leaderboard/linking on next visit
 *
 * Expensive operations (leaderboard, match linking, H2H, community matchups)
 * are deferred to the client side — triggered when the user next opens the app
 * and sees the needsRecompute flag.
 */
import type { WriteBatch } from "firebase-admin/firestore";
import { getAdminDb } from "../firebase-admin.ts";
import { expandEventName } from "../../../src/lib/event-name.ts";
import { isNoticeable, planImport } from "../../../src/lib/match-dedup.ts";
import { roundFromEntry } from "../../../src/lib/match-notes.ts";
import { sanitizeVenueForWrite } from "../../../src/lib/venue-normalize.ts";
import type { AutoSyncMatch } from "./gem-scraper.ts";
import type { MatchRecord } from "../../../src/types/index.ts";
import { reconcileWallet } from "./cosmetics-economy.ts";

interface ImportResult {
  imported: number;
  total: number;
  skippedDuplicates: number;
}

/** Convert extension-format match into Firestore match document fields */
function toMatchDoc(m: AutoSyncMatch) {
  const doc: Record<string, unknown> = {
    date: m.date,
    heroPlayed: m.hero || "Unknown",
    opponentHero: "Unknown",
    opponentName: m.opponent,
    result: m.result,
    format: m.format || "Unknown",
    notes: `${expandEventName(m.event)} | ${roundFromEntry(m)}`,
    source: "auto-sync",
  };

  if (m.opponentGemId) doc.opponentGemId = m.opponentGemId;
  // Drop junk venue strings (mis-parsed player names, dates, event blurbs).
  const cleanVenue = sanitizeVenueForWrite(m.venue);
  if (cleanVenue) doc.venue = cleanVenue;
  if (m.eventType) doc.eventType = m.eventType;
  if (m.rated !== undefined) doc.rated = m.rated;
  if (m.gemEventId) doc.gemEventId = m.gemEventId;

  return doc as unknown as MatchRecord;
}

/**
 * Import auto-synced matches for a user.
 * Deduplicates, batch-writes, registers GEM ID, and sets needsRecompute flag.
 */
export async function processServerImport(
  userId: string,
  matches: AutoSyncMatch[],
  userGemId: string
): Promise<ImportResult> {
  const db = getAdminDb();
  const matchesCol = db.collection("users").doc(userId).collection("matches");

  const stored = (await matchesCol.get()).docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
  const { fresh, completions } = planImport(stored, matches.map(toMatchDoc));

  // Max 500 per batch
  const BATCH_SIZE = 500;
  const now = new Date().toISOString();
  const writes: ((batch: WriteBatch) => void)[] = [
    // update() fails for a match the player has deleted in the meantime: the next sync tries again
    ...completions.map((c) => (batch: WriteBatch) => void batch.update(matchesCol.doc(c.stored.id), { ...c.details })),
    ...fresh.map((m) => (batch: WriteBatch) => void batch.set(matchesCol.doc(), { ...m, createdAt: now })),
  ];
  for (let i = 0; i < writes.length; i += BATCH_SIZE) {
    const batch = db.batch();
    writes.slice(i, i + BATCH_SIZE).forEach((write) => write(batch));
    await batch.commit();
  }

  // Register GEM ID mapping
  if (userGemId) {
    await db.collection("gemIds").doc(userGemId).set({ userId });
  }

  // Tell the profile how it went, and the client to redo leaderboard entry, match
  // linking, H2H, etc. on the next visit if there is anything to redo.
  const profileRef = db.collection("users").doc(userId).collection("profile").doc("main");
  await profileRef.update({
    "gemSyncStatus.lastSyncAt": now,
    "gemSyncStatus.lastStatus": "success",
    "gemSyncStatus.matchesImported": fresh.length,
    ...(fresh.length > 0 || completions.some(isNoticeable) ? { needsRecompute: true } : {}),
  });

  // Mint any coins owed for the newly imported matches (idempotent; safe no-op
  // if the achievement/wallet docs aren't set up yet). Never block the import.
  if (fresh.length > 0) {
    try {
      await reconcileWallet(db, userId);
    } catch {
      /* economy is best-effort; import already succeeded */
    }
  }

  return { imported: fresh.length, total: matches.length, skippedDuplicates: matches.length - fresh.length };
}
