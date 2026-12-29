import {
  collection,
  addDoc,
  getDoc,
  getDocs,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  query,
  orderBy,
  limit,
  where,
  startAfter,
  writeBatch,
  deleteField,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "./firebase";
import type { FeedEvent, ImportFeedEvent, AchievementFeedEvent, PlacementFeedEvent, FaBdokuFeedEvent, FaBdokuCardFeedEvent, CrosswordFeedEvent, HeroGuesserFeedEvent, MatchupManiaFeedEvent, TriviaFeedEvent, TimelineFeedEvent, ConnectionsFeedEvent, RampageFeedEvent, KnockoutFeedEvent, BrawlFeedEvent, NinjaComboFeedEvent, ShadowStrikeFeedEvent, BladeDashFeedEvent, UserProfile, ImportSource, Achievement, EventStats, MatchRecord } from "@/types";
import type { PlayoffFinish } from "./stats";

function feedCollection() {
  return collection(db, "feedEvents");
}

/** Surface Firestore "missing index" errors so they're impossible to miss in the console. */
function logFirestoreError(context: string, error: unknown): void {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes("index") || msg.includes("requires an index")) {
    console.error(
      `%c[MISSING INDEX] ${context}: ${msg}`,
      "color: red; font-weight: bold; font-size: 14px",
    );
  } else {
    console.error(`[Feed] ${context}:`, error);
  }
}

/** Enrich feed event data with optional team, league, + photo fields from profile */
async function enrichWithProfileFields(clean: Record<string, unknown>, profile: UserProfile): Promise<void> {
  if (profile.photoUrl) clean.photoUrl = profile.photoUrl;
  if (profile.teamId) {
    clean.teamId = profile.teamId;
    try {
      const teamSnap = await getDoc(doc(db, "teams", profile.teamId));
      if (teamSnap.exists()) {
        const teamData = teamSnap.data();
        if (teamData.name) clean.teamName = teamData.name;
        if (teamData.iconUrl) clean.teamIconUrl = teamData.iconUrl;
      }
    } catch { /* team fetch is best-effort */ }
  }
  // The league the user chose to "wear" as a badge (opt-in primaryLeagueId). Only
  // badge when the league has an icon AND the user is currently a member — verified
  // here so a stale (kicked) or console-forged primaryLeagueId can't fake it.
  if (profile.primaryLeagueId) {
    try {
      const leagueSnap = await getDoc(doc(db, "leagues", profile.primaryLeagueId));
      const l = leagueSnap.data();
      if (leagueSnap.exists() && l?.iconUrl) {
        const memberSnap = await getDoc(doc(db, "leagues", profile.primaryLeagueId, "members", profile.uid));
        if (memberSnap.exists()) {
          if (l.name) clean.leagueName = l.name;
          if (l.slug) clean.leagueSlug = l.slug;
          clean.leagueIconUrl = l.iconUrl;
        }
      }
    } catch { /* league fetch is best-effort */ }
  }
}

export async function createImportFeedEvent(
  profile: UserProfile,
  matchCount: number,
  topHeroes: string[],
  source?: ImportSource
): Promise<void> {
  // Don't publish feed events for private or feed-hidden profiles
  if (!profile.isPublic || profile.hideFromFeed) return;

  const data: Omit<ImportFeedEvent, "id"> = {
    type: "import",
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    matchCount,
    source,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }

  await enrichWithProfileFields(clean, profile);
  if (topHeroes.length > 0) clean.topHeroes = topHeroes.slice(0, 3);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createAchievementFeedEvent(
  profile: UserProfile,
  achievements: Achievement[],
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed || achievements.length === 0) return;

  const data: Omit<AchievementFeedEvent, "id"> = {
    type: "achievement",
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    achievements: achievements.map((a) => ({
      id: a.id,
      name: a.name,
      icon: a.icon,
      rarity: a.rarity,
    })),
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

/** The player's post about their finish at this event, if there is one. */
async function findPlacement(userId: string, eventName: string, eventDate: string) {
  const { docs } = await getDocs(
    query(
      feedCollection(),
      where("userId", "==", userId),
      where("type", "==", "placement"),
      where("eventDate", "==", eventDate),
      where("eventName", "==", eventName),
      limit(1),
    ),
  );
  return docs[0] ?? null;
}

export async function createPlacementFeedEvent(
  profile: UserProfile,
  finish: PlayoffFinish,
  hero?: string,
  decklistUrl?: string,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  if (await findPlacement(profile.uid, finish.eventName, finish.eventDate)) return;

  const data: Omit<PlacementFeedEvent, "id"> = {
    type: "placement",
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    placementType: finish.type,
    eventName: finish.eventName,
    eventDate: finish.eventDate,
    eventType: finish.eventType,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);
  if (hero && hero !== "Unknown") clean.hero = hero;
  if (decklistUrl) clean.decklistUrl = decklistUrl;

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

/** Puts the hero of these events on the posts about their finishes. Many imports don't bring
 *  the hero, so the player often picks it after the post is out. */
export async function setPlacementHeroes(userId: string, events: EventStats[]): Promise<void> {
  const { computePlayoffFinishes } = await import("./stats");
  for (const { eventName, eventDate, hero } of computePlayoffFinishes(events)) {
    if (!hero || hero === "Unknown") continue;
    const post = await findPlacement(userId, eventName, eventDate);
    if (post && post.data().hero !== hero) await updateDoc(post.ref, { hero });
  }
  invalidateFeedCache();
}

/** Attach, replace, or clear (pass null) the decklist URL on this user's existing
 *  placement feed event for a given event. No-op when no placement doc exists (e.g.
 *  a private profile, or an event with no playoff finish). Used by the Events-tab
 *  "add decklist" editor to backfill finishes imported before the URL was provided. */
export async function setPlacementDecklistUrl(
  userId: string,
  eventName: string,
  eventDate: string,
  decklistUrl: string | null,
): Promise<void> {
  const post = await findPlacement(userId, eventName, eventDate);
  if (!post) return;
  await updateDoc(post.ref, { decklistUrl: decklistUrl ?? deleteField() });
  invalidateFeedCache();
}

export async function createFaBdokuFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  correctCount: number,
  guessesUsed: number,
  grid: ("correct" | "wrong" | "empty")[][],
  uniquenessScore?: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  // Dedup: don't post multiple events for the same puzzle+subtype
  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "fabdoku"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<FaBdokuFeedEvent, "id"> = {
    type: "fabdoku",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    correctCount,
    guessesUsed,
    grid: grid.flat(),
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);
  if (uniquenessScore !== undefined) clean.uniquenessScore = uniquenessScore;

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createCrosswordFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  wordsFound: number,
  totalWords: number,
  elapsedSeconds: number,
  checksUsed: number,
  revealsUsed: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  // Dedup: don't post multiple events for the same puzzle+subtype
  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "crossword"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<CrosswordFeedEvent, "id"> = {
    type: "crossword",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    wordsFound,
    totalWords,
    elapsedSeconds,
    checksUsed,
    revealsUsed,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createHeroGuesserFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  guessCount: number,
  maxGuesses: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  // Dedup: don't post multiple events for the same puzzle+subtype
  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "heroguesser"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<HeroGuesserFeedEvent, "id"> = {
    type: "heroguesser",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    guessCount,
    maxGuesses,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createMatchupManiaFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  score: number,
  totalRounds: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "matchupmania"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<MatchupManiaFeedEvent, "id"> = {
    type: "matchupmania",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    score,
    totalRounds,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createTriviaFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  score: number,
  totalQuestions: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "trivia"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<TriviaFeedEvent, "id"> = {
    type: "trivia",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    score,
    totalQuestions,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createTimelineFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  livesRemaining: number,
  totalItems: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "timeline"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<TimelineFeedEvent, "id"> = {
    type: "timeline",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    livesRemaining,
    totalItems,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createConnectionsFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  groupsFound: number,
  mistakesUsed: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "connections"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<ConnectionsFeedEvent, "id"> = {
    type: "connections",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    groupsFound,
    mistakesUsed,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createShadowStrikeFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  flips: number,
  elapsedMs: number,
  pairsFound: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "shadowstrike"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createShadowStrikeFeedEvent dupCheck", error);
  }

  const data: Omit<ShadowStrikeFeedEvent, "id"> = {
    type: "shadowstrike",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    flips,
    elapsedMs,
    pairsFound,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createBladeDashFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  elapsedMs: number,
  hintsUsed: number,
  wordsSolved: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "bladedash"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createBladeDashFeedEvent dupCheck", error);
  }

  const data: Omit<BladeDashFeedEvent, "id"> = {
    type: "bladedash",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    elapsedMs,
    hintsUsed,
    wordsSolved,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

/** Post a FaBdoku feed event for a guest (no profile required). */
export async function createGuestFaBdokuFeedEvent(
  puzzleDate: string,
  won: boolean,
  correctCount: number,
  guessesUsed: number,
  grid: ("correct" | "wrong" | "empty")[][],
  uniquenessScore?: number,
): Promise<void> {
  // Dedup: only one guest event per puzzle date
  const dupCheck = query(
    feedCollection(),
    where("userId", "==", "guest"),
    where("type", "==", "fabdoku"),
    where("date", "==", puzzleDate),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Record<string, unknown> = {
    type: "fabdoku",
    subtype: "completed",
    userId: "guest",
    username: "guest",
    displayName: "Guest",
    isPublic: true,
    date: puzzleDate,
    won,
    correctCount,
    guessesUsed,
    grid: grid.flat(),
    createdAt: new Date().toISOString(),
  };
  if (uniquenessScore !== undefined) data.uniquenessScore = uniquenessScore;

  await addDoc(feedCollection(), data);
  invalidateFeedCache();
}

/** Delete all FaBdoku feed events for a user on a given date (used by admin reset). */
export async function deleteFaBdokuFeedEvents(
  userId: string,
  puzzleDate: string,
): Promise<void> {
  const q = query(
    feedCollection(),
    where("userId", "==", userId),
    where("type", "==", "fabdoku"),
    where("date", "==", puzzleDate),
  );
  const snap = await getDocs(q);
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  invalidateFeedCache();
}

export async function createFaBdokuCardFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  correctCount: number,
  guessesUsed: number,
  grid: ("correct" | "wrong" | "empty")[][],
  uniquenessScore?: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  const dupCheck = query(
    feedCollection(),
    where("userId", "==", profile.uid),
    where("type", "==", "fabdoku-cards"),
    where("date", "==", puzzleDate),
    where("subtype", "==", subtype),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Omit<FaBdokuCardFeedEvent, "id"> = {
    type: "fabdoku-cards",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    correctCount,
    guessesUsed,
    grid: grid.flat(),
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);
  if (uniquenessScore !== undefined) clean.uniquenessScore = uniquenessScore;

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createGuestFaBdokuCardFeedEvent(
  puzzleDate: string,
  won: boolean,
  correctCount: number,
  guessesUsed: number,
  grid: ("correct" | "wrong" | "empty")[][],
  uniquenessScore?: number,
): Promise<void> {
  const dupCheck = query(
    feedCollection(),
    where("userId", "==", "guest"),
    where("type", "==", "fabdoku-cards"),
    where("date", "==", puzzleDate),
    limit(1),
  );
  const existing = await getDocs(dupCheck);
  if (!existing.empty) return;

  const data: Record<string, unknown> = {
    type: "fabdoku-cards",
    subtype: "completed",
    userId: "guest",
    username: "guest",
    displayName: "Guest",
    isPublic: true,
    date: puzzleDate,
    won,
    correctCount,
    guessesUsed,
    grid: grid.flat(),
    createdAt: new Date().toISOString(),
  };
  if (uniquenessScore !== undefined) data.uniquenessScore = uniquenessScore;

  await addDoc(feedCollection(), data);
  invalidateFeedCache();
}

/** Delete all placement feed events for a specific event (used when an event is deleted). */
export async function deleteFeedEventsForEvent(
  userId: string,
  eventName: string,
  eventDate: string,
): Promise<void> {
  // Single-field query (auto-indexed) + client-side filter to avoid needing a composite index
  const q = query(
    feedCollection(),
    where("userId", "==", userId),
  );
  const snapshot = await getDocs(q);
  const matching = snapshot.docs.filter((d) => {
    const data = d.data();
    return data.type === "placement" && data.eventName === eventName && data.eventDate === eventDate;
  });
  if (matching.length === 0) return;
  await Promise.all(matching.map((d) => deleteDoc(d.ref)));
  invalidateFeedCache();
}

// ── Cached one-time fetch (replaces real-time onSnapshot subscription) ──

const feedCache = new Map<string, { events: FeedEvent[]; timestamp: number }>();
const FEED_CACHE_TTL = 5 * 60_000; // 5 minutes

export async function getFeedEvents(limitCount = 50, typeFilter: FeedEventType = "all"): Promise<FeedEvent[]> {
  const now = Date.now();
  const cached = feedCache.get(typeFilter);
  if (cached && now - cached.timestamp < FEED_CACHE_TTL) {
    return cached.events;
  }

  try {
    const constraints: QueryConstraint[] = [
      where("isPublic", "==", true),
      orderBy("createdAt", "desc"),
      limit(limitCount),
    ];
    if (typeFilter !== "all") {
      constraints.push(where("type", "==", typeFilter));
    }
    const q = query(feedCollection(), ...constraints);
    const snapshot = await getDocs(q);
    const events = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as FeedEvent[];
    feedCache.set(typeFilter, { events, timestamp: now });
    return events;
  } catch (error) {
    logFirestoreError("getFeedEvents", error);
    return cached?.events || [];
  }
}

export function invalidateFeedCache() {
  feedCache.clear();
}

export type FeedEventType = "all" | "import" | "achievement" | "placement" | "article" | "fabdoku" | "crossword" | "heroguesser" | "matchupmania" | "trivia" | "timeline" | "connections" | "rampage" | "kayosknockout" | "brutebrawl" | "ninjacombo" | "shadowstrike" | "bladedash";

export interface PaginatedFeedResult {
  events: FeedEvent[];
  hasMore: boolean;
  /** ISO timestamp of the last event — pass as `cursor` to load the next page */
  lastTimestamp: string | null;
}

/** Paginated feed fetch for the Discover page. Not cached — always hits Firestore. */
export async function getFeedEventsPaginated(
  pageSize: number,
  typeFilter: FeedEventType = "all",
  cursor?: string,
): Promise<PaginatedFeedResult> {
  const constraints: QueryConstraint[] = [
    where("isPublic", "==", true),
    orderBy("createdAt", "desc"),
  ];

  if (typeFilter !== "all") {
    constraints.push(where("type", "==", typeFilter));
  }

  if (cursor) {
    constraints.push(startAfter(cursor));
  }

  constraints.push(limit(pageSize + 1)); // fetch one extra to check hasMore

  const q = query(feedCollection(), ...constraints);
  const snapshot = await getDocs(q);
  const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as FeedEvent[];

  const hasMore = docs.length > pageSize;
  const events = hasMore ? docs.slice(0, pageSize) : docs;
  const lastTimestamp = events.length > 0 ? events[events.length - 1].createdAt : null;

  return { events, hasMore, lastTimestamp };
}

/** Delete a single feed event by ID. */
export async function deleteFeedEvent(eventId: string): Promise<void> {
  await deleteDoc(doc(db, "feedEvents", eventId));
  invalidateFeedCache();
}

/** Shows or hides a player's feed events, as their profile settings say. */
export async function syncFeedEventsVisibility(profile: UserProfile): Promise<void> {
  const isPublic = profile.isPublic && !profile.hideFromFeed;
  const snapshot = await getDocs(query(feedCollection(), where("userId", "==", profile.uid)));
  const changed = snapshot.docs.filter((d) => d.data().isPublic !== isPublic);

  const batchSize = 500;
  for (let i = 0; i < changed.length; i += batchSize) {
    const batch = writeBatch(db);
    changed.slice(i, i + batchSize).forEach((d) => batch.update(d.ref, { isPublic }));
    await batch.commit();
  }
  invalidateFeedCache();
}

/** Posts the placements that aren't in the feed yet: those from a private time, or of restored matches. */
export async function addMissingPlacements(profile: UserProfile, matches: MatchRecord[]): Promise<void> {
  const { computeEventStats, computePlayoffFinishes } = await import("./stats");
  for (const finish of computePlayoffFinishes(computeEventStats(matches))) {
    await createPlacementFeedEvent(profile, finish, finish.hero).catch(() => {});
  }
  invalidateFeedCache();
}

/** Delete ALL feed events for a user (used when clearing all matches or deleting account). */
export async function deleteAllFeedEventsForUser(userId: string): Promise<void> {
  const q = query(feedCollection(), where("userId", "==", userId));
  const snapshot = await getDocs(q);
  if (snapshot.docs.length === 0) return;

  const batchSize = 500;
  for (let i = 0; i < snapshot.docs.length; i += batchSize) {
    const batch = writeBatch(db);
    snapshot.docs.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  invalidateFeedCache();
}

// ── Reactions ──

export async function createRampageFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  score: number,
  targetHP: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "rampage"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createRampageFeedEvent dupCheck", error);
  }

  const data: Omit<RampageFeedEvent, "id"> = {
    type: "rampage",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    score,
    targetHP,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createKnockoutFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  score: number,
  targetHP: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "kayosknockout"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createKnockoutFeedEvent dupCheck", error);
  }

  const data: Omit<KnockoutFeedEvent, "id"> = {
    type: "kayosknockout",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    score,
    targetHP,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createBrawlFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  totalDamage: number,
  targetDamage: number,
  defenderName: string,
  difficulty: string,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "brutebrawl"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createBrawlFeedEvent dupCheck", error);
  }

  const data: Omit<BrawlFeedEvent, "id"> = {
    type: "brutebrawl",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    totalDamage,
    targetDamage,
    defenderName,
    difficulty,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export async function createNinjaComboFeedEvent(
  profile: UserProfile,
  subtype: "completed" | "shared",
  puzzleDate: string,
  won: boolean,
  totalDamage: number,
  targetDamage: number,
  comboCount: number,
  maxStreak: number,
): Promise<void> {
  if (!profile.isPublic || profile.hideFromFeed) return;

  try {
    const dupCheck = query(
      feedCollection(),
      where("userId", "==", profile.uid),
      where("type", "==", "ninjacombo"),
      where("date", "==", puzzleDate),
      where("subtype", "==", subtype),
      limit(1),
    );
    const existing = await getDocs(dupCheck);
    if (!existing.empty) return;
  } catch (error) {
    logFirestoreError("createNinjaComboFeedEvent dupCheck", error);
  }

  const data: Omit<NinjaComboFeedEvent, "id"> = {
    type: "ninjacombo",
    subtype,
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    date: puzzleDate,
    won,
    totalDamage,
    targetDamage,
    comboCount,
    maxStreak,
    createdAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  await enrichWithProfileFields(clean, profile);

  await addDoc(feedCollection(), clean);
  invalidateFeedCache();
}

export const FEED_REACTIONS = [
  { key: "gg", label: "GG" },
  { key: "goagain", label: "Go Again" },
  { key: "majestic", label: "Majestic" },
  { key: "dominate", label: "Dominate" },
] as const;

export type FeedReactionKey = (typeof FEED_REACTIONS)[number]["key"];

function reactionNotifId(eventId: string, reacterUid: string, reactionKey: string): string {
  return `reaction_${eventId}_${reacterUid}_${reactionKey}`;
}

const PLACEMENT_LABELS: Record<string, string> = {
  champion: "win",
  finalist: "finalist finish",
  top4: "Top 4",
  top8: "Top 8",
};

/** Short, human-readable summary of a feed event suitable for use after the word "your". */
export function summarizeFeedEvent(event: FeedEvent): string {
  switch (event.type) {
    case "import": {
      const n = event.matchCount;
      return `import of ${n} match${n === 1 ? "" : "es"}`;
    }
    case "achievement": {
      const n = event.achievements.length;
      if (n === 1) return `achievement "${event.achievements[0].name}"`;
      return `${n} new achievements`;
    }
    case "placement": {
      const label = PLACEMENT_LABELS[event.placementType] ?? event.placementType;
      const eventName = event.eventName?.trim();
      return eventName ? `${label} at ${eventName}` : label;
    }
    case "fabdoku": return "FaBdoku solve";
    case "fabdoku-cards": return "FaBdoku Cards solve";
    case "crossword": return "Crossword solve";
    case "heroguesser": return "Hero Guesser run";
    case "matchupmania": return "Matchup Mania score";
    case "trivia": return "Trivia score";
    case "timeline": return "Timeline run";
    case "connections": return "Connections result";
    case "rampage": return "Rampage run";
    case "kayosknockout": return "Kayo's Knockout";
    case "brutebrawl": return "Brute Brawl";
    case "ninjacombo": return "Ninja Combo";
    case "shadowstrike": return "Shadow Strike";
    case "bladedash": return "Blade Dash";
    case "article": return `article "${event.title}"`;
    default: return "activity";
  }
}

export interface ReactionContext {
  ownerUid?: string;
  reacterName?: string;
  reacterPhoto?: string;
  eventType?: string;
  eventSummary?: string;
}

export async function addFeedReaction(
  eventId: string,
  reactionKey: string,
  userId: string,
  ctx?: ReactionContext,
): Promise<void> {
  const docRef = doc(db, "feedEvents", eventId);
  await updateDoc(docRef, {
    [`reactions.${reactionKey}`]: arrayUnion(userId),
  });
  invalidateFeedCache();

  if (ctx?.ownerUid && ctx.ownerUid !== userId) {
    const label = FEED_REACTIONS.find((r) => r.key === reactionKey)?.label ?? reactionKey;
    const notifRef = doc(db, "users", ctx.ownerUid, "notifications", reactionNotifId(eventId, userId, reactionKey));
    const payload: Record<string, unknown> = {
      type: "reaction",
      reactionKey,
      reactionLabel: label,
      reacterUid: userId,
      reacterName: ctx.reacterName ?? "",
      feedEventId: eventId,
      createdAt: new Date().toISOString(),
      read: false,
    };
    if (ctx.reacterPhoto) payload.reacterPhoto = ctx.reacterPhoto;
    if (ctx.eventType) payload.feedEventType = ctx.eventType;
    if (ctx.eventSummary) payload.feedEventSummary = ctx.eventSummary;
    await setDoc(notifRef, payload).catch(() => {});
  }
}

export async function removeFeedReaction(
  eventId: string,
  reactionKey: string,
  userId: string,
  ctx?: ReactionContext,
): Promise<void> {
  const docRef = doc(db, "feedEvents", eventId);
  await updateDoc(docRef, {
    [`reactions.${reactionKey}`]: arrayRemove(userId),
  });
  invalidateFeedCache();

  if (ctx?.ownerUid && ctx.ownerUid !== userId) {
    const notifRef = doc(db, "users", ctx.ownerUid, "notifications", reactionNotifId(eventId, userId, reactionKey));
    await deleteDoc(notifRef).catch(() => {});
  }
}
