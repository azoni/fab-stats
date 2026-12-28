import {
  collection,
  doc,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  where,
  limit,
  writeBatch,
  runTransaction,
  deleteField,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { logActivity } from "./activity-log";
import { logToEcosystem } from "./mcp-webhook";
import { sanitizeVenueForWrite } from "./venue-normalize";
import { completesHeroes, isNoticeable, planImport } from "./match-dedup";
import type { MatchRecord, UserProfile } from "@/types";

function matchesCollection(userId: string) {
  return collection(db, "users", userId, "matches");
}

/** A match as Firestore wants it: no undefined values, no id (that's the document's
 *  own name; a copy inside it would win when the match is read), and no junk venue
 *  (mis-parsed player names, dates, event blurbs). */
function toMatchDoc(match: Partial<MatchRecord>, createdAt: string): Record<string, unknown> {
  const clean: Record<string, unknown> = { createdAt };
  for (const [k, v] of Object.entries(match)) {
    if (v !== undefined && k !== "id" && k !== "createdAt") clean[k] = v;
  }
  if (typeof clean.venue === "string") {
    const venue = sanitizeVenueForWrite(clean.venue);
    if (venue) clean.venue = venue;
    else delete clean.venue;
  }
  return clean;
}

export function subscribeToMatches(
  userId: string,
  callback: (matches: MatchRecord[]) => void
): Unsubscribe {
  const q = query(matchesCollection(userId), orderBy("createdAt", "desc"), limit(1000));
  return onSnapshot(q, (snapshot) => {
    const matches = snapshot.docs.map((d) => ({
      ...d.data(),
      id: d.id,
    })) as MatchRecord[];
    callback(matches);
  });
}

export async function addMatchFirestore(
  userId: string,
  match: Omit<MatchRecord, "id" | "createdAt">
): Promise<MatchRecord> {
  const now = new Date().toISOString();
  const docRef = await addDoc(matchesCollection(userId), toMatchDoc(match, now));
  logToEcosystem("match_logged", `Match logged: ${match.heroPlayed || "hero"}`, `vs ${match.opponentHero || "opponent"} — ${match.result}`);
  return { ...match, id: docRef.id, createdAt: now };
}

export async function updateMatchFirestore(
  userId: string,
  matchId: string,
  updates: Partial<Omit<MatchRecord, "id" | "createdAt">>
): Promise<void> {
  const docRef = doc(db, "users", userId, "matches", matchId);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) clean[k] = v;
    else clean[k] = deleteField(); // Remove field from Firestore document
  }
  // Drop junk venue strings if this edit sets one.
  if (typeof clean.venue === "string") {
    const cv = sanitizeVenueForWrite(clean.venue);
    if (cv) clean.venue = cv;
    else clean.venue = deleteField();
  }
  await updateDoc(docRef, clean);
}

export async function deleteMatchFirestore(
  userId: string,
  matchId: string
): Promise<void> {
  const docRef = doc(db, "users", userId, "matches", matchId);
  await deleteDoc(docRef);
}

export interface ImportOutcome {
  /** New matches */
  imported: number;
  /** Matches that were stored already and got a hero, a store, … they were missing */
  completed: number;
  /** What the community matchups haven't counted yet. Those counters only add up,
   *  so they must never get the whole history. */
  toCount: MatchRecord[];
}

export async function importMatchesFirestore(
  userId: string,
  matches: Omit<MatchRecord, "id" | "createdAt">[]
): Promise<ImportOutcome> {
  const existing = await getDocs(query(matchesCollection(userId)));
  const stored = existing.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
  const { fresh, completions } = planImport(stored, matches);

  const batchSize = 500;
  for (let i = 0; i < completions.length; i += batchSize) {
    const batch = writeBatch(db);
    for (const { stored: m, details } of completions.slice(i, i + batchSize)) {
      batch.update(doc(matchesCollection(userId), m.id), { ...details });
    }
    await batch.commit();
  }

  const toCount = completions.filter(completesHeroes).map((c) => ({ ...c.stored, ...c.details }));
  for (let i = 0; i < fresh.length; i += batchSize) {
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    for (const match of fresh.slice(i, i + batchSize)) {
      const docRef = doc(matchesCollection(userId));
      const clean = toMatchDoc(match, now);
      batch.set(docRef, clean);
      toCount.push({ ...clean, id: docRef.id } as unknown as MatchRecord);
    }
    await batch.commit();
  }

  const completed = completions.filter(isNoticeable).length;
  if (fresh.length > 0 || completed > 0) {
    logToEcosystem("matches_imported", `${fresh.length} matches imported`, `Batch import: ${fresh.length} new, ${completed} completed`);
  }

  return { imported: fresh.length, completed, toCount };
}

export async function batchUpdateMatchesFirestore(
  userId: string,
  matchIds: string[],
  changes: Partial<Omit<MatchRecord, "id" | "createdAt">>
): Promise<void> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(changes)) {
    if (v !== undefined) clean[k] = v;
    else clean[k] = deleteField(); // Remove field from Firestore document
  }
  // Sanitize/clear a venue when one is being set (mirror the other write paths).
  if (typeof clean.venue === "string") {
    const cv = sanitizeVenueForWrite(clean.venue);
    if (cv) clean.venue = cv;
    else clean.venue = deleteField();
  }
  const batchSize = 500;
  for (let i = 0; i < matchIds.length; i += batchSize) {
    const batch = writeBatch(db);
    const chunk = matchIds.slice(i, i + batchSize);
    for (const matchId of chunk) {
      batch.update(doc(db, "users", userId, "matches", matchId), clean);
    }
    await batch.commit();
  }
}

export async function batchDeleteMatchesFirestore(
  userId: string,
  matchIds: string[]
): Promise<void> {
  const batchSize = 500;
  for (let i = 0; i < matchIds.length; i += batchSize) {
    const batch = writeBatch(db);
    matchIds.slice(i, i + batchSize).forEach((id) => batch.delete(doc(db, "users", userId, "matches", id)));
    await batch.commit();
  }
}

export async function clearAllMatchesFirestore(
  userId: string
): Promise<void> {
  const snapshot = await getDocs(query(matchesCollection(userId)));
  const batchSize = 500;

  for (let i = 0; i < snapshot.docs.length; i += batchSize) {
    const batch = writeBatch(db);
    snapshot.docs.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

// ── Profile functions ──

export async function getProfile(userId: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, "users", userId, "profile", "main"));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

export function subscribeToProfile(
  userId: string,
  callback: (profile: UserProfile | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, "users", userId, "profile", "main"), (snap) => {
    callback(snap.exists() ? (snap.data() as UserProfile) : null);
  });
}

export async function isUsernameTaken(username: string): Promise<boolean> {
  const snap = await getDoc(doc(db, "usernames", username.toLowerCase()));
  return snap.exists();
}

export async function createProfile(
  userId: string,
  profile: Omit<UserProfile, "uid" | "createdAt">
): Promise<void> {
  const username = profile.username.toLowerCase();

  await runTransaction(db, async (transaction) => {
    const usernameRef = doc(db, "usernames", username);
    const usernameSnap = await transaction.get(usernameRef);

    if (usernameSnap.exists()) {
      throw new Error("Username is already taken");
    }

    // Anyone can read this, so a private player's names stay out of it.
    transaction.set(usernameRef, {
      userId,
      ...(profile.isPublic && {
        displayName: profile.displayName,
        searchName: profile.searchName || profile.displayName.toLowerCase(),
      }),
    });
    // Strip undefined values — Firestore rejects them
    const profileData: Record<string, unknown> = {
      username,
      uid: userId,
      createdAt: new Date().toISOString(),
    };
    for (const [k, v] of Object.entries(profile)) {
      if (v !== undefined) profileData[k] = v;
    }
    transaction.set(doc(db, "users", userId, "profile", "main"), profileData);
  });
}

export async function getProfileByUsername(
  username: string
): Promise<UserProfile | null> {
  const usernameSnap = await getDoc(doc(db, "usernames", username.toLowerCase()));
  if (!usernameSnap.exists()) return null;

  const { userId } = usernameSnap.data() as { userId: string };
  return getProfile(userId);
}

/** A player's full match records. Only for the player themselves and admins; the
 *  rules refuse everyone else, who gets the public part from lib/player-matches. */
export async function getMatchesByUserId(userId: string): Promise<MatchRecord[]> {
  const snap = await getDocs(query(matchesCollection(userId), orderBy("createdAt", "desc")));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id })) as MatchRecord[];
}

export async function searchUsernames(
  prefix: string,
  maxResults = 20
): Promise<{ username: string; userId: string }[]> {
  if (!prefix.trim()) return [];
  // Strip commas and extra spaces so "Biggs, Ryan" becomes "biggs ryan"
  const lower = prefix.toLowerCase().replace(/,/g, "").replace(/\s+/g, " ").trim();
  const end = lower.slice(0, -1) + String.fromCharCode(lower.charCodeAt(lower.length - 1) + 1);

  // Search by username prefix
  const usernameQ = query(
    collection(db, "usernames"),
    where("__name__", ">=", lower),
    where("__name__", "<", end),
    limit(maxResults)
  );

  // Search by searchName prefix (first/last/display name)
  const nameQ = query(
    collection(db, "usernames"),
    where("searchName", ">=", lower),
    where("searchName", "<", end),
    limit(maxResults)
  );

  const queries = [getDocs(usernameQ), getDocs(nameQ)];

  // Also try reversed word order: "biggs ryan" → "ryan biggs"
  const words = lower.split(" ");
  if (words.length >= 2) {
    const reversed = [...words].reverse().join(" ");
    const revEnd = reversed.slice(0, -1) + String.fromCharCode(reversed.charCodeAt(reversed.length - 1) + 1);
    const revQ = query(
      collection(db, "usernames"),
      where("searchName", ">=", reversed),
      where("searchName", "<", revEnd),
      limit(maxResults)
    );
    queries.push(getDocs(revQ));
  }

  // If the query looks like a GEM ID (all digits), also try a GEM ID lookup
  const gemIdPromise = /^\d+$/.test(lower) ? lookupGemId(lower) : Promise.resolve(null);

  const [snaps, gemUserId] = await Promise.all([
    Promise.all(queries),
    gemIdPromise,
  ]);

  const seen = new Set<string>();
  const results: { username: string; userId: string }[] = [];

  // If GEM ID matched, find the username for that user and add it first
  if (gemUserId) {
    const usernameSnap = await getDocs(
      query(collection(db, "usernames"), where("userId", "==", gemUserId), limit(1))
    );
    for (const d of usernameSnap.docs) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        results.push({ username: d.id, userId: gemUserId });
      }
    }
  }

  for (const snap of snaps) {
    for (const d of snap.docs) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      results.push({
        username: d.id,
        userId: (d.data() as { userId: string }).userId,
      });
    }
  }

  return results.slice(0, maxResults);
}

/** Players found by username, name or GEM ID, without those whose profile the reader may not open. */
export async function searchPlayers(text: string, maxResults = 20): Promise<UserProfile[]> {
  const found = await searchUsernames(text, maxResults);
  const profiles = await Promise.all(found.map((p) => getProfile(p.userId).catch(() => null)));
  return profiles.filter((p): p is UserProfile => p !== null);
}

export async function updateProfile(
  userId: string,
  updates: Partial<Pick<UserProfile, "displayName" | "photoUrl" | "isPublic" | "profileVisibility" | "firstName" | "lastName" | "searchName" | "earnings" | "showNameOnProfiles" | "hideFromSpotlight" | "hideFromFeed" | "hideFromGuests" | "gemId" | "unlockedCans" | "showcase" | "showcaseSecondary" | "selectedEmblem" | "selectedClassEmblem" | "notificationsEnabled" | "socialLinks" | "borderStyle" | "borderEventType" | "borderPlacement" | "underlineEventType" | "underlinePlacement" | "selectedBadgeIds" | "siteBackgroundId" | "selectedAvatarFrameId" | "selectedCompanionId" | "selectedAuraId" | "selectedNameplateId" | "needsRecompute" | "trophyDesigns">>
): Promise<void> {
  const profileRef = doc(db, "users", userId, "profile", "main");
  // Strip undefined values — Firestore rejects them
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) clean[k] = v;
  }

  // Copies first: if one fails, the profile keeps its old setting and the player can try again.
  const COPIED_FIELDS = ["displayName", "searchName", "isPublic", "hideFromGuests", "hideFromSpotlight", "hideFromFeed", "showNameOnProfiles"] as const;
  if (COPIED_FIELDS.some((field) => field in updates)) {
    const profile = await getProfile(userId);
    // Loaded here, because this file is part of every page and the feed isn't.
    if (profile) await (await import("./profile-copies")).updateProfileCopies({ ...profile, ...clean }, updates);
  }
  await updateDoc(profileRef, clean);

  logActivity("profile_update", Object.keys(updates).join(", "));
}

export async function uploadProfilePhoto(
  userId: string,
  dataUrl: string
): Promise<void> {
  const profileRef = doc(db, "users", userId, "profile", "main");
  await setDoc(profileRef, { photoUrl: dataUrl }, { merge: true });
}

// ── GEM ID functions ──

export async function registerGemId(userId: string, gemId: string): Promise<void> {
  await setDoc(doc(db, "gemIds", gemId), { userId });
}

export async function lookupGemId(gemId: string): Promise<string | null> {
  const snap = await getDoc(doc(db, "gemIds", gemId));
  if (!snap.exists()) return null;
  return (snap.data() as { userId: string }).userId;
}

export async function deleteGemId(gemId: string): Promise<void> {
  await deleteDoc(doc(db, "gemIds", gemId));
}

export async function updateOpponentHeroForUser(
  targetUserId: string,
  matchId: string,
  opponentHero: string
): Promise<void> {
  const matchRef = doc(db, "users", targetUserId, "matches", matchId);
  await updateDoc(matchRef, { opponentHero });
}

/** Send a hero correction request notification to a linked opponent. */
export async function sendHeroCorrectionNotification(
  targetUserId: string,
  requesterUid: string,
  requesterName: string,
  targetMatchId: string,
  suggestedHero: string,
  matchSummary: string,
): Promise<void> {
  await addDoc(collection(db, "users", targetUserId, "notifications"), {
    type: "heroCorrection",
    requesterUid,
    requesterName,
    targetMatchId,
    suggestedHero,
    matchSummary,
    createdAt: new Date().toISOString(),
    read: false,
  });
}
