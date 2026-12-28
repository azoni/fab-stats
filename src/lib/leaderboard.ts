import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  getDocs,
  query,
  where,
  limit,
  type QueryConstraint,
} from "firebase/firestore";
import { db, auth } from "./firebase";
import { inOrderPlayed, computeOverallStats, computeEventStats, computePlayoffFinishes, computeMinorEventFinishes, getEventType, isRatedMatch } from "./stats";
import { computeEloRating } from "./elo";
import { isBlockedUser } from "./blocked-users";
import { normalizeVenueName } from "./venue-normalize";
import { localDateStr, getWeekStart, getMonthStart, getWindowEnd } from "./rolling-windows";
import { readCompactLeaderboard } from "./leaderboard-compact";
import type { LeaderboardEntry, MatchRecord, UserProfile } from "@/types";
import { MatchResult } from "@/types";
import { splitNotes } from "./match-notes";

function isValidHeroName(name: string): boolean {
  if (!name || name.length < 2) return false;
  const lower = name.toLowerCase().trim();
  const blocked = [
    "not rated", "rated", "unrated", "competitive", "casual",
    "classic constructed", "blitz", "draft", "sealed", "clash",
    "ultimate pit fight", "other", "unknown",
  ];
  if (blocked.includes(lower)) return false;
  if (/\b(19|20)\d{2}\b/.test(name)) return false;
  return true;
}

function leaderboardCollection() {
  return collection(db, "leaderboard");
}

// Date helpers moved to ./rolling-windows (Firebase-free, shared with the
// compactor function); re-exported for the existing importers.
export { getWeekStart, getMonthStart } from "./rolling-windows";

/** The parts of an entry that repeat the player's profile. */
function profileFields(profile: UserProfile) {
  return {
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
    showNameOnProfiles: profile.showNameOnProfiles ?? false,
    hideFromSpotlight: profile.hideFromSpotlight ?? false,
    hideFromGuests: profile.hideFromGuests ?? false,
  };
}

/** Brings those parts in line with the profile, for when it changes and the matches don't. */
export async function syncLeaderboardProfile(profile: UserProfile): Promise<void> {
  const ref = doc(leaderboardCollection(), profile.uid);
  if (!(await getDoc(ref)).exists()) return; // no matches yet
  await updateDoc(ref, { ...profileFields(profile), updatedAt: new Date().toISOString() });
  kept.delete(`own|${profile.uid}`);
}

export async function updateLeaderboardEntry(
  profile: UserProfile,
  matches: MatchRecord[]
): Promise<void> {
  if (matches.length === 0) return;

  const overall = computeOverallStats(matches);
  const events = computeEventStats(matches);
  const { streaks } = overall;

  // Rated stats (exclude byes)
  const ratedMatches = matches.filter((m) => isRatedMatch(m) && m.result !== MatchResult.Bye);
  const ratedWins = ratedMatches.filter((m) => m.result === MatchResult.Win).length;
  const ratedSorted = inOrderPlayed(ratedMatches);
  let ratedWinStreak = 0;
  let currentRatedStreak = 0;
  for (const m of ratedSorted) {
    if (m.result === MatchResult.Win) {
      currentRatedStreak++;
      ratedWinStreak = Math.max(ratedWinStreak, currentRatedStreak);
    } else if (m.result === MatchResult.Bye) {
      // Byes don't break or extend streaks
    } else {
      currentRatedStreak = 0;
    }
  }

  // Event wins (events where wins > losses)
  const eventWins = events.filter((e) => e.wins > e.losses).length;

  // Hero diversity + breakdown
  const heroData = new Map<string, { matches: number; wins: number }>();
  for (const m of matches) {
    if (m.heroPlayed && isValidHeroName(m.heroPlayed) && m.result !== MatchResult.Bye) {
      const cur = heroData.get(m.heroPlayed) || { matches: 0, wins: 0 };
      cur.matches++;
      if (m.result === MatchResult.Win) cur.wins++;
      heroData.set(m.heroPlayed, cur);
    }
  }
  const heroEntries = [...heroData.entries()].sort((a, b) => b[1].matches - a[1].matches);
  const topHero = heroEntries[0]?.[0] || "Unknown";
  const topHeroMatches = heroEntries[0]?.[1]?.matches || 0;
  const heroBreakdown = heroEntries.slice(0, 5).map(([hero, data]) => ({
    hero,
    matches: data.matches,
    wins: data.wins,
    winRate: data.matches > 0 ? (data.wins / data.matches) * 100 : 0,
  }));

  // Hero breakdown by format + event type (for meta page filtering)
  const heroDetailedData = new Map<string, { matches: number; wins: number; dates: Set<string>; eventKeys: Set<string> }>();
  for (const m of matches) {
    if (m.heroPlayed && isValidHeroName(m.heroPlayed) && m.result !== MatchResult.Bye) {
      const et = getEventType(m);
      const key = `${m.heroPlayed}|${m.format}|${et}`;
      const cur = heroDetailedData.get(key) || { matches: 0, wins: 0, dates: new Set<string>(), eventKeys: new Set<string>() };
      cur.matches++;
      if (m.result === MatchResult.Win) cur.wins++;
      if (m.date) cur.dates.add(m.date);
      // Track unique events by event name + date (from match notes: "EventName | Round")
      const eventName = splitNotes(m.notes).event;
      if (eventName && m.date) cur.eventKeys.add(`${eventName}|${m.date}`);
      heroDetailedData.set(key, cur);
    }
  }
  const heroBreakdownDetailed = [...heroDetailedData.entries()]
    .sort((a, b) => b[1].matches - a[1].matches)
    .map(([key, data]) => {
      const [hero, format, eventType] = key.split("|");
      return {
        hero,
        format,
        eventType,
        matches: data.matches,
        wins: data.wins,
        winRate: data.matches > 0 ? Math.round((data.wins / data.matches) * 1000) / 10 : 0,
        dates: [...data.dates].sort(),
        eventKeys: [...data.eventKeys],
      };
    });

  // Weekly stats
  const weekStart = getWeekStart();
  const windowEnd = getWindowEnd();
  let weeklyMatchList = matches.filter((m) => m.date >= weekStart && m.date <= windowEnd && m.result !== MatchResult.Bye);
  // Guard against bulk-import pollution: if nearly all matches land in "this week"
  // the dates are almost certainly wrong (set to the import date, not the event date)
  if (weeklyMatchList.length > matches.length * 0.8 && matches.length > 30) {
    weeklyMatchList = [];
  }
  const weeklyWins = weeklyMatchList.filter((m) => m.result === MatchResult.Win).length;

  // Weekly hero breakdown (for meta filtering by week)
  const weeklyHeroData = new Map<string, { matches: number; wins: number }>();
  for (const m of weeklyMatchList) {
    if (m.heroPlayed && isValidHeroName(m.heroPlayed)) {
      const et = getEventType(m);
      const key = `${m.heroPlayed}|${m.format}|${et}`;
      const cur = weeklyHeroData.get(key) || { matches: 0, wins: 0 };
      cur.matches++;
      if (m.result === MatchResult.Win) cur.wins++;
      weeklyHeroData.set(key, cur);
    }
  }
  const weeklyHeroBreakdown = [...weeklyHeroData.entries()]
    .sort((a, b) => b[1].matches - a[1].matches)
    .slice(0, 15)
    .map(([key, data]) => {
      const [hero, format, eventType] = key.split("|");
      return { hero, format, eventType, matches: data.matches, wins: data.wins };
    });

  // Monthly stats
  const monthStart = getMonthStart();
  let monthlyMatchList = matches.filter((m) => m.date >= monthStart && m.date <= windowEnd && m.result !== MatchResult.Bye);
  if (monthlyMatchList.length > matches.length * 0.8 && matches.length > 50) {
    monthlyMatchList = [];
  }
  const monthlyWins = monthlyMatchList.filter((m) => m.result === MatchResult.Win).length;

  // Monthly hero breakdown (for meta filtering by month)
  const monthlyHeroData = new Map<string, { matches: number; wins: number }>();
  for (const m of monthlyMatchList) {
    if (m.heroPlayed && isValidHeroName(m.heroPlayed)) {
      const et = getEventType(m);
      const key = `${m.heroPlayed}|${m.format}|${et}`;
      const cur = monthlyHeroData.get(key) || { matches: 0, wins: 0 };
      cur.matches++;
      if (m.result === MatchResult.Win) cur.wins++;
      monthlyHeroData.set(key, cur);
    }
  }
  const monthlyHeroBreakdown = [...monthlyHeroData.entries()]
    .sort((a, b) => b[1].matches - a[1].matches)
    .slice(0, 15)
    .map(([key, data]) => {
      const [hero, format, eventType] = key.split("|");
      return { hero, format, eventType, matches: data.matches, wins: data.wins };
    });

  // Armory stats
  const armoryMatchList = matches.filter((m) => getEventType(m) === "Armory" && m.result !== MatchResult.Bye);
  const armoryWins = armoryMatchList.filter((m) => m.result === MatchResult.Win).length;
  const armoryEvents = events.filter((e) => e.eventType === "Armory").length;

  // Playoff finishes (top 8+)
  const playoffFinishes = computePlayoffFinishes(events);
  const totalTop8s = playoffFinishes.length;
  const top8sByEventType: Record<string, number> = {};
  for (const f of playoffFinishes) {
    top8sByEventType[f.eventType] = (top8sByEventType[f.eventType] || 0) + 1;
  }
  const totalFinalists = playoffFinishes.filter((f) => f.type === "finalist").length;

  // Minor event finishes (Armory/Skirmish/RTN/PQ)
  const minorEventFinishes = computeMinorEventFinishes(events);
  const minorTop8sByEventType: Record<string, number> = {};
  for (const f of minorEventFinishes) {
    minorTop8sByEventType[f.eventType] = (minorTop8sByEventType[f.eventType] || 0) + 1;
  }

  // Top 8 heroes - which hero was played at each playoff/minor competitive finish
  const top8HeroKeys = new Set<string>();
  const top8Heroes = [
    ...playoffFinishes,
    ...minorEventFinishes
      .filter((f) => ["Skirmish", "Road to Nationals", "ProQuest", "Showdown"].includes(f.eventType))
      .map((f) => ({
        ...f,
        type: f.type === "undefeated" ? "champion" as const : f.type,
      })),
  ]
    .filter((f) => {
      if (!f.hero || !isValidHeroName(f.hero)) return false;
      const key = `${f.eventName}|${f.eventDate}|${f.eventType}|${f.hero}|${f.type}`;
      if (top8HeroKeys.has(key)) return false;
      top8HeroKeys.add(key);
      return true;
    })
    .map((f) => ({
      hero: f.hero!,
      eventType: f.eventType,
      placementType: f.type,
      eventDate: f.eventDate,
      format: f.format,
      eventName: f.eventName,
    }));

  // Unique opponents (exclude byes and "Unknown")
  const opponentNames = new Set<string>();
  for (const m of matches) {
    if (m.result === MatchResult.Bye) continue;
    const name = m.opponentName?.trim();
    if (name && name.toLowerCase() !== "unknown" && !/^bye$/i.test(name)) {
      opponentNames.add(name.toLowerCase());
    }
  }

  // Longest loss streak
  const sortedForStreaks = inOrderPlayed(matches);
  let longestLossStreak = 0;
  let currentLossStreak = 0;
  for (const m of sortedForStreaks) {
    if (m.result === MatchResult.Bye) continue;
    if (m.result === MatchResult.Loss) {
      currentLossStreak++;
      longestLossStreak = Math.max(longestLossStreak, currentLossStreak);
    } else {
      currentLossStreak = 0;
    }
  }

  // Unique venues + venue breakdown (incl. per-venue hero + format mix, which
  // the store-aggregator rolls up into a store-wide breakdown).
  const venueNames = new Set<string>();
  type VenueAcc = { matches: number; wins: number; heroes: Map<string, { matches: number; wins: number }>; formats: Map<string, number> };
  const venueAgg = new Map<string, VenueAcc>();
  for (const m of matches) {
    // Normalize + drop junk venues (mis-parsed player names, dates, event
    // blurbs) so they never enter venueBreakdown / venueSlugs.
    const v = normalizeVenueName(m.venue);
    if (v && v.toLowerCase() !== "unknown") {
      venueNames.add(v.toLowerCase());
      if (m.result !== MatchResult.Bye) {
        const cur = venueAgg.get(v) || { matches: 0, wins: 0, heroes: new Map(), formats: new Map() };
        const win = m.result === MatchResult.Win;
        cur.matches++;
        if (win) cur.wins++;
        if (m.heroPlayed && m.heroPlayed !== "Unknown") {
          const h = cur.heroes.get(m.heroPlayed) || { matches: 0, wins: 0 };
          h.matches++;
          if (win) h.wins++;
          cur.heroes.set(m.heroPlayed, h);
        }
        if (m.format) cur.formats.set(m.format, (cur.formats.get(m.format) || 0) + 1);
        venueAgg.set(v, cur);
      }
    }
  }
  const venueBreakdown = [...venueAgg.entries()]
    .sort((a, b) => b[1].matches - a[1].matches)
    // Cap generously (was 10). This list drives store membership: a player only
    // counts toward a store if it's in their venueBreakdown, so a low cap dropped
    // multi-venue grinders from their less-frequent stores. 50 covers virtually
    // everyone while keeping the doc + venueSlugs index small.
    .slice(0, 50)
    .map(([venue, data]) => ({
      venue,
      matches: data.matches,
      wins: data.wins,
      winRate: data.matches > 0 ? Math.round((data.wins / data.matches) * 1000) / 10 : 0,
      heroes: [...data.heroes.entries()]
        .sort((a, b) => b[1].matches - a[1].matches)
        .slice(0, 6)
        .map(([hero, d]) => ({ hero, matches: d.matches, wins: d.wins })),
      formats: [...data.formats.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([format, matches]) => ({ format, matches })),
    }));

  // Flat slugified venue list for store-directory lookups. Lets us query
  // `where("venueSlugs", "array-contains", slug)` instead of scanning the
  // entire leaderboard collection to find one store's players.
  const venueSlugs = [
    ...new Set(
      venueBreakdown
        .map((v) => v.venue.toLowerCase().replace(/[^a-z0-9]/g, ""))
        .filter((s) => s.length >= 2),
    ),
  ];

  const entry: Omit<LeaderboardEntry, never> = {
    userId: profile.uid,
    ...profileFields(profile),
    totalMatches: overall.totalMatches,
    totalWins: overall.totalWins,
    totalLosses: overall.totalLosses,
    totalDraws: overall.totalDraws,
    totalByes: overall.totalByes,
    winRate: overall.overallWinRate,
    longestWinStreak: streaks.longestWinStreak,
    currentWinStreak: streaks.currentStreak?.type === MatchResult.Win ? streaks.currentStreak.count : 0,
    currentStreakType: streaks.currentStreak?.type === MatchResult.Win ? "win" : streaks.currentStreak?.type === MatchResult.Loss ? "loss" : null,
    currentStreakCount: streaks.currentStreak?.count || 0,
    ratedMatches: ratedMatches.length,
    ratedWins,
    ratedWinRate: ratedMatches.length > 0 ? (ratedWins / ratedMatches.length) * 100 : 0,
    ratedWinStreak,
    eventsPlayed: events.length,
    eventWins,
    uniqueHeroes: heroData.size,
    heroCompletionPct: overall.totalMatches > 0 ? Math.round(matches.filter((m) => m.result !== MatchResult.Bye && m.heroPlayed && m.heroPlayed !== "Unknown").length / overall.totalMatches * 100) : 0,
    opponentHeroCompletionPct: overall.totalMatches > 0 ? Math.round(matches.filter((m) => m.result !== MatchResult.Bye && m.opponentHero && m.opponentHero !== "Unknown").length / overall.totalMatches * 100) : 0,
    bothHeroesCompletionPct: overall.totalMatches > 0 ? Math.round(matches.filter((m) => m.result !== MatchResult.Bye && m.heroPlayed && m.heroPlayed !== "Unknown" && m.opponentHero && m.opponentHero !== "Unknown").length / overall.totalMatches * 100) : 0,
    topHero,
    topHeroMatches,
    weeklyMatches: weeklyMatchList.length,
    weeklyWins,
    weekStart,
    monthlyMatches: monthlyMatchList.length,
    monthlyWins,
    monthlyWinRate: monthlyMatchList.length > 0 ? (monthlyWins / monthlyMatchList.length) * 100 : 0,
    monthStart,
    earnings: profile.earnings,
    armoryMatches: armoryMatchList.length,
    armoryWins,
    armoryWinRate: armoryMatchList.length > 0 ? (armoryWins / armoryMatchList.length) * 100 : 0,
    armoryEvents,
    heroBreakdown,
    heroBreakdownDetailed,
    weeklyHeroBreakdown,
    monthlyHeroBreakdown,
    totalTop8s,
    top8sByEventType,
    minorTop8sByEventType,
    top8Heroes,
    totalFinalists,
    uniqueOpponents: opponentNames.size,
    longestLossStreak,
    uniqueVenues: venueNames.size,
    venueBreakdown,
    venueSlugs,
    eloRating: computeEloRating(matches),
    createdAt: profile.createdAt,
    updatedAt: new Date().toISOString(),
  };

  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(entry)) {
    if (v !== undefined) clean[k] = v;
  }
  if (profile.photoUrl) clean.photoUrl = profile.photoUrl;

  // Write team fields if user is on a team
  if (profile.teamId) {
    try {
      const teamSnap = await getDoc(doc(db, "teams", profile.teamId));
      if (teamSnap.exists()) {
        const teamData = teamSnap.data();
        clean.teamId = profile.teamId;
        clean.teamName = teamData.name;
        if (teamData.iconUrl) clean.teamIconUrl = teamData.iconUrl;
        if (teamData.visibility) clean.teamVisibility = teamData.visibility;
      }
    } catch { /* skip if team fetch fails */ }
  }

  // Write the "worn" league badge (opt-in primaryLeagueId). setDoc overwrites the
  // whole doc, so clearing primaryLeagueId (or losing membership) drops these on the
  // next write. Only badge when the league has an icon AND the user is a member —
  // verified here so a stale (kicked) or console-forged value can't fake it.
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
    } catch { /* skip if league fetch fails */ }
  }

  await setDoc(doc(leaderboardCollection(), profile.uid), clean);
  // The next page shows the player these numbers. Everybody else's stay cached: the home
  // page syncs on every visit, and a full read each time would cost ~2,400 documents.
  if (profile.uid === auth.currentUser?.uid) {
    kept.set(`own|${profile.uid}`, { entries: sanitizeEntries([clean as unknown as LeaderboardEntry]), ts: Date.now() });
  }
}

// ── Reading entries ──

// Every full read is ~2,400 documents and leaderboards move slowly, so what was
// read is kept for half an hour and shared by everything that asks meanwhile.
const CACHE_TTL = 30 * 60_000;
const kept = new Map<string, { entries: LeaderboardEntry[]; ts: number }>();
const inflight = new Map<string, Promise<LeaderboardEntry[]>>();

const isKept = (key: string) => Date.now() - (kept.get(key)?.ts ?? 0) < CACHE_TTL;

function keep(key: string, read: () => Promise<LeaderboardEntry[]>): Promise<LeaderboardEntry[]> {
  if (isKept(key)) return Promise.resolve(kept.get(key)!.entries);
  let running = inflight.get(key);
  if (!running) {
    running = read()
      .then((entries) => {
        kept.set(key, { entries, ts: Date.now() });
        return entries;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, running);
  }
  return running;
}

export function invalidateLeaderboardCache() {
  kept.clear();
}

function sanitizeEntries(docs: LeaderboardEntry[]): LeaderboardEntry[] {
  // Rolling windows: data is stale when the stored window has no overlap
  // with the current window. Weekly covers 7 days, monthly covers 30 days.
  // Stored window: [entry.start, entry.start + period]. No overlap when
  // entry.start + period < currentStart, i.e. entry.start < currentStart - period.
  const weeklyCutoff = localDateStr(14);  // 7-day window written >7 days before current start → no overlap
  const monthlyCutoff = localDateStr(60); // 30-day window written >30 days before current start → no overlap

  return docs.filter((entry) => !isBlockedUser(entry.userId)).map((entry) => {
    // Backfill heroCompletionPct for entries that predate the field
    if (entry.heroCompletionPct === undefined) {
      // Estimate from hero breakdown: matches with known heroes vs total
      if (entry.heroBreakdownDetailed && entry.heroBreakdownDetailed.length > 0 && entry.totalMatches > 0) {
        const knownMatches = entry.heroBreakdownDetailed.reduce((sum, h) => sum + h.matches, 0);
        entry.heroCompletionPct = Math.round((knownMatches / entry.totalMatches) * 100);
      } else if (entry.heroBreakdown && entry.heroBreakdown.length > 0 && entry.totalMatches > 0) {
        const knownMatches = entry.heroBreakdown.reduce((sum, h) => sum + h.matches, 0);
        entry.heroCompletionPct = Math.round((knownMatches / entry.totalMatches) * 100);
      } else {
        entry.heroCompletionPct = 0;
      }
    }
    if (entry.opponentHeroCompletionPct === undefined) entry.opponentHeroCompletionPct = 0;
    if (entry.bothHeroesCompletionPct === undefined) entry.bothHeroesCompletionPct = 0;
    if (!entry.weekStart || entry.weekStart < weeklyCutoff) {
      entry.weeklyMatches = 0;
      entry.weeklyWins = 0;
      entry.weekStart = getWeekStart();
      entry.weeklyHeroBreakdown = [];
    }

    if (!entry.monthStart || entry.monthStart < monthlyCutoff) {
      entry.monthlyMatches = 0;
      entry.monthlyWins = 0;
      entry.monthlyWinRate = 0;
      entry.monthStart = getMonthStart();
      entry.monthlyHeroBreakdown = [];
    }

    // Sanitize bulk-import pollution
    if (entry.weeklyMatches > entry.totalMatches * 0.8 && entry.totalMatches > 30) {
      entry.weeklyMatches = 0;
      entry.weeklyWins = 0;
    }
    if (entry.monthlyMatches > entry.totalMatches * 0.8 && entry.totalMatches > 50) {
      entry.monthlyMatches = 0;
      entry.monthlyWins = 0;
      entry.monthlyWinRate = 0;
    }

    return entry;
  });
}

/** The filters the rules ask of a list: public players, and for guests only those who don't hide from them. */
function visibleTo(isAuthenticated: boolean): QueryConstraint[] {
  const isPublic = where("isPublic", "==", true);
  return isAuthenticated ? [isPublic] : [isPublic, where("hideFromGuests", "==", false)];
}

async function readEntries(...constraints: QueryConstraint[]): Promise<LeaderboardEntry[]> {
  const snapshot = await getDocs(query(leaderboardCollection(), ...constraints));
  return sanitizeEntries(snapshot.docs.map((d) => d.data() as LeaderboardEntry));
}

/** The compactor's snapshot (community/_lb_*): the list and rank fields of every entry in
 *  a few documents. Null when it is missing or stale. */
async function readSnapshot(isAuthenticated: boolean): Promise<LeaderboardEntry[] | null> {
  try {
    return await keep(`snapshot|${isAuthenticated}`, async () => {
      const rows = await readCompactLeaderboard(isAuthenticated);
      if (!rows) throw new Error("No current snapshot");
      return sanitizeEntries(rows.filter((row) => row.isPublic === true));
    });
  } catch {
    return null;
  }
}

/** Further back than this the full scan is the better read: it isn't much longer,
 *  and every other window can use it. */
const RECENT_DAYS = 120;

/**
 * Entries updated since a date (YYYY-MM-DD), for pages that only look at matches
 * played from then on: a match is always imported after it was played. About 90
 * documents for a week instead of a full scan.
 */
function readRecentEntries(since: string, isAuthenticated: boolean): Promise<LeaderboardEntry[]> {
  return keep(`since ${since}|${isAuthenticated}`, async () => {
    // From a day earlier: match dates are the event's own, updatedAt is UTC.
    const from = new Date(Date.parse(since) - 24 * 60 * 60_000).toISOString();
    const entries = await readEntries(...visibleTo(isAuthenticated), where("updatedAt", ">=", from));
    // In the full scan's order, so heroes that tie rank the same either way.
    return entries.sort((a, b) => (a.userId < b.userId ? -1 : 1));
  });
}

async function readPublicEntries(isAuthenticated: boolean, options: GetLeaderboardOptions): Promise<LeaderboardEntry[]> {
  const full = `full|${isAuthenticated}`;
  const snapshot = options.compact ? await readSnapshot(isAuthenticated) : null;
  if (snapshot) return snapshot;
  if (options.since && options.since >= localDateStr(RECENT_DAYS) && !isKept(full)) {
    try {
      return await readRecentEntries(options.since, isAuthenticated);
    } catch (e) {
      // This query needs an index of its own (firestore.indexes.json).
      console.warn("Recent leaderboard entries unavailable, reading all of them:", e);
    }
  }
  return keep(full, () => readEntries(...visibleTo(isAuthenticated)));
}

/** The reader's own entry: newer than the snapshot after an import, and theirs to see when it's private. */
async function readOwnEntry(): Promise<LeaderboardEntry | undefined> {
  const uid = auth.currentUser?.uid;
  if (!uid) return undefined;
  const own = keep(`own|${uid}`, async () => {
    const snap = await getDoc(doc(leaderboardCollection(), uid));
    return snap.exists() ? sanitizeEntries([snap.data() as LeaderboardEntry]) : [];
  });
  return (await own.catch(() => []))[0];
}

export interface GetLeaderboardOptions {
  /** Read the compactor's snapshot (list/rank fields only) and fall back to
   *  the full scan when it is missing or stale. */
  compact?: boolean;
  /** Only entries updated since this date (YYYY-MM-DD), which covers every
   *  match played since then. More than 120 days back it returns all of them. */
  since?: string;
}

/** Whose entries: public players, those and the reader, or (admins only) everybody's. */
export type LeaderboardScope = "public" | "withMe" | "all";

export async function getLeaderboardEntries(
  scope: LeaderboardScope = "public",
  isAuthenticated = true,
  options: GetLeaderboardOptions = {},
): Promise<LeaderboardEntry[]> {
  const entries = await readPublicEntries(isAuthenticated, options);
  if (!isAuthenticated) return entries;

  const [own, others] = await Promise.all([
    readOwnEntry(),
    scope === "all" ? keep("private", () => readEntries(where("isPublic", "==", false))) : [],
  ]);
  const all = [...entries, ...others];
  if (!own) return all;
  const at = all.findIndex((e) => e.userId === own.userId);
  if (own.isPublic === true || scope !== "public") all.splice(at === -1 ? all.length : at, at === -1 ? 0 : 1, own);
  else if (at !== -1) all.splice(at, 1);
  return all;
}

/** Finds a public player by a username or display name they had when they last synced. */
export async function findUserIdByStaleUsername(name: string): Promise<string | null> {
  for (const field of ["username", "displayName"]) {
    const filters = [...visibleTo(!!auth.currentUser), where(field, "==", name), limit(1)];
    const snap = await getDocs(query(leaderboardCollection(), ...filters));
    if (!snap.empty) return snap.docs[0].id;
  }
  return null;
}
