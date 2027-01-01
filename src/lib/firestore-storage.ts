import {
  collection,
  doc,
  addDoc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  orderBy,
  where,
  limit,
  writeBatch,
  runTransaction,
  deleteField,
  waitForPendingWrites,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { logActivity } from "./activity-log";
import { logToEcosystem } from "./mcp-webhook";
import { sanitizeVenueForWrite } from "./venue-normalize";
import { completesHeroes, isNoticeable, planImport } from "./match-dedup";
import { forgetMatches } from "./match-store";
import { readCollection, readDocument } from "./firestore-direct";
import { clearMarksWhen, hasUnsentChanges, sent } from "./unsent";
import type { MatchRecord, MatchUpdates, UserProfile } from "@/types";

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

export async function addMatchFirestore(
  userId: string,
  match: Omit<MatchRecord, "id" | "createdAt">
): Promise<MatchRecord> {
  const now = new Date().toISOString();
  const docRef = await sent(addDoc(matchesCollection(userId), toMatchDoc(match, now)));
  logToEcosystem("match_logged");
  return { ...match, id: docRef.id, createdAt: now };
}

export interface ImportOutcome {
  /** New matches */
  imported: number;
  /** Their ids */
  added: string[];
  /** Matches that were stored already and got a hero, a store, … they were missing */
  completed: number;
  /** What the community matchups haven't counted yet. Those counters only add up,
   *  so they must never get the whole history. */
  toCount: MatchRecord[];
  /** All of the player's matches, as they are now */
  after: MatchRecord[];
}

/** The matches to import, or a function that chooses them once it knows what is stored. */
type ToImport =
  | Omit<MatchRecord, "id" | "createdAt">[]
  | ((stored: MatchRecord[]) => Omit<MatchRecord, "id" | "createdAt">[]);

/** One import at a time, also between the tabs of a browser: the second one has to see what
 *  the first one saved, or the same match is there twice. */
export async function importMatchesFirestore(userId: string, matches: ToImport): Promise<ImportOutcome> {
  const run = () => importNow(userId, matches);
  return navigator.locks ? await navigator.locks.request(`fab-import:${userId}`, run) : run();
}

/** Cuts what is to be written into pieces for one commit each. What belongs to one event stays
 *  together: if saving stops halfway, no event is here with only some of its rounds. */
export function inBatches<W extends { event: string }>(writes: readonly W[], size = 500): W[][] {
  const batches: W[][] = [];
  for (let start = 0, end = 0; start < writes.length; start = end) {
    const full = Math.min(start + size, writes.length);
    end = full;
    while (end > start && end < writes.length && writes[end].event === writes[end - 1].event) end--;
    if (end === start) end = full;
    batches.push(writes.slice(start, end));
  }
  return batches;
}

async function importNow(userId: string, matches: ToImport): Promise<ImportOutcome> {
  // From the server or not at all: without a connection getDocs() answers with whatever this
  // device has kept, and every other match would be added a second time
  const existing = await getDocsFromServer(matchesCollection(userId));
  const stored = existing.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
  const { fresh, completions } = planImport(stored, typeof matches === "function" ? matches(stored) : matches);
  const completedNow = new Map(completions.map((c) => [c.stored, { ...c.stored, ...c.details }]));
  const toCount = completions.filter(completesHeroes).flatMap((c) => completedNow.get(c.stored) ?? []);
  const added: MatchRecord[] = [];
  const now = new Date().toISOString();
  const writes = [
    ...completions.map(({ stored: m, details }) => ({
      event: m.gemEventId || m.date,
      into: (batch: WriteBatch) => batch.update(doc(matchesCollection(userId), m.id), { ...details }),
    })),
    ...fresh.map((match) => {
      const docRef = doc(matchesCollection(userId));
      const clean = toMatchDoc(match, now);
      added.push({ ...clean, id: docRef.id } as unknown as MatchRecord);
      return { event: match.gemEventId || match.date, into: (batch: WriteBatch) => batch.set(docRef, clean) };
    }),
  ];

  try {
    for (const piece of inBatches(writes)) {
      const batch = writeBatch(db);
      for (const { into } of piece) into(batch);
      await sent(batch.commit());
    }
  } finally {
    // Also when it stopped halfway: the pages must read the list again
    forgetMatches(userId);
  }

  const completed = completions.filter(isNoticeable).length;
  if (fresh.length > 0 || completed > 0) {
    logToEcosystem("matches_imported", fresh.length);
  }

  return {
    imported: fresh.length,
    added: added.map((m) => m.id),
    completed,
    toCount: [...toCount, ...added],
    after: [...stored.map((m) => completedNow.get(m) ?? m), ...added],
  };
}

export async function batchUpdateMatchesFirestore(
  userId: string,
  matchIds: string[],
  changes: MatchUpdates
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
    await sent(batch.commit());
  }
}

// ── Profile functions ──

async function getProfileFromClient(userId: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, "users", userId, "profile", "main"));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

/** Null if there is none. Fails if whoever is asking may not see it. */
export async function getProfile(userId: string): Promise<UserProfile | null> {
  if (!hasUnsentChanges()) {
    try {
      return (await readDocument(`users/${userId}/profile/main`)) as unknown as UserProfile;
    } catch {
      // The client tells which it is: none, not allowed, or no connection
    }
  }
  return getProfileFromClient(userId);
}

/** The signed-in player's profile, or null if there is none yet. Tries until there is an
 *  answer: a failed read must not pass for "no profile", which sends the player to set one up. */
export async function waitForProfile(userId: string, onTrouble?: () => void): Promise<UserProfile | null> {
  const unsent = hasUnsentChanges();
  let there = false;

  const askClient = async () => {
    for (let wait = 1000; ; wait = Math.min(wait * 2, 10_000)) {
      try {
        const profile = await getProfileFromClient(userId);
        if (unsent) clearMarksWhen(waitForPendingWrites(db)).catch(() => {});
        return profile;
      } catch (err) {
        if (there || auth.currentUser?.uid !== userId) return null; // signed out or switched while waiting
        console.error("Couldn't read the profile, trying again:", err);
        onTrouble?.();
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  };
  if (unsent) return askClient();

  // The plain way has the answer before Firestore's client is up, but doesn't try again
  const profile = await Promise.any([readDocument(`users/${userId}/profile/main`), askClient()]);
  there = true;
  return profile as UserProfile | null;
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

/** Returns false, and changes nothing, when the player has a profile already. */
export async function createProfile(
  userId: string,
  profile: Omit<UserProfile, "uid" | "createdAt">
): Promise<boolean> {
  const username = profile.username.toLowerCase();

  return runTransaction(db, async (transaction) => {
    const profileRef = doc(db, "users", userId, "profile", "main");
    if ((await transaction.get(profileRef)).exists()) return false;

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
    transaction.set(profileRef, profileData);
    return true;
  });
}

/** Whose username this is, or null if it's nobody's. */
export async function findUserId(username: string): Promise<string | null> {
  const name = username.toLowerCase();
  const entry = await readDocument(`usernames/${encodeURIComponent(name)}`).catch(async () =>
    (await getDoc(doc(db, "usernames", name))).data(),
  );
  return (entry?.userId as string | undefined) ?? null;
}

export async function getProfileByUsername(username: string): Promise<UserProfile | null> {
  const userId = await findUserId(username);
  return userId ? getProfile(userId) : null;
}

/** A player's full match records. Only for the player themselves and admins; the
 *  rules refuse everyone else, who gets the public part from lib/player-matches.
 *  From the database or not at all: what this device has kept can be weeks old. */
export async function getMatchesByUserId(userId: string): Promise<MatchRecord[]> {
  if (!hasUnsentChanges()) {
    try {
      return (await readCollection(`users/${userId}/matches`, "createdAt")) as unknown as MatchRecord[];
    } catch (err) {
      console.warn("Asking for the matches the long way:", err);
    }
  }
  const list = query(matchesCollection(userId), orderBy("createdAt", "desc"));
  for (let tries = 1; ; tries++) {
    try {
      const snap = await getDocsFromServer(list);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })) as MatchRecord[];
    } catch (err) {
      // Just after the start, or when a phone wakes up, the connection may take a few seconds
      if (tries === 5 || (err as { code?: string }).code !== "unavailable") throw err;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}

/** Whether a player has any match. Asks for one, not for the whole list. */
export async function hasAnyMatch(userId: string): Promise<boolean> {
  if (!hasUnsentChanges()) {
    try {
      return (await readCollection(`users/${userId}/matches`, "createdAt", 1)).length > 0;
    } catch (err) {
      console.warn("Asking for a match the long way:", err);
    }
  }
  return !(await getDocsFromServer(query(matchesCollection(userId), limit(1)))).empty;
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
  await sent(updateDoc(profileRef, clean));

  logActivity("profile_update", Object.keys(updates).join(", "));
}

export async function uploadProfilePhoto(
  userId: string,
  dataUrl: string
): Promise<void> {
  const profileRef = doc(db, "users", userId, "profile", "main");
  await sent(setDoc(profileRef, { photoUrl: dataUrl }, { merge: true }));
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
  await sent(updateDoc(matchRef, { opponentHero }));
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
