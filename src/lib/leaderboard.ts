import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db, auth } from "./firebase";
import { computeOverallStats, computeEventStats, computeOpponentStats, computePlayoffFinishes, computeMinorEventFinishes, getEventType } from "./stats";
import { computeEloRating } from "./elo";
import { isBlockedUser } from "./blocked-users";
import { normalizeVenueName } from "./venue-normalize";
import { localDateStr, getWeekStart, getMonthStart, getWindowEnd } from "./rolling-windows";
import { readCompactLeaderboard } from "./leaderboard-compact";
import type { LeaderboardEntry, MatchRecord, UserProfile } from "@/types";
import { MatchResult } from "@/types";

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

export async function updateLeaderboardEntry(
  profile: UserProfile,
  matches: MatchRecord[]
): Promise<void> {
  if (matches.length === 0) return;

  const overall = computeOverallStats(matches);
  const events = computeEventStats(matches);
  const { streaks } = overall;

  // Rated stats (exclude byes)
  const ratedMatches = matches.filter((m) => m.rated && m.result !== MatchResult.Bye);
  const ratedWins = ratedMatches.filter((m) => m.result === MatchResult.Win).length;
  const ratedSorted = [...ratedMatches].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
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
      const eventName = m.notes?.split(" | ")[0]?.trim();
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

  // Nemesis — opponent with worst win rate (min 3 matches)
  const oppStats = computeOpponentStats(matches).filter(
    (o) => o.totalMatches >= 3 && o.opponentName !== "Unknown"
  );
  const nemesisOpp = oppStats.length > 0
    ? oppStats.reduce((worst, o) => (o.winRate < worst.winRate ? o : worst))
    : null;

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
  const sortedForStreaks = [...matches].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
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
    username: profile.username,
    displayName: profile.displayName,
    isPublic: profile.isPublic,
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
    nemesis: nemesisOpp?.opponentName,
    nemesisWinRate: nemesisOpp?.winRate,
    nemesisMatches: nemesisOpp?.totalMatches,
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
    showNameOnProfiles: profile.showNameOnProfiles ?? false,
    hideFromSpotlight: profile.hideFromSpotlight ?? false,
    hideFromGuests: profile.hideFromGuests ?? false,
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
  // The compact snapshot (published by the compactor every 30 min) would show
  // this user their pre-sync numbers for up to a cycle — patch their own row
  // in the in-memory compact caches so the next page sees the fresh entry.
  patchOwnCompactEntry(clean as unknown as LeaderboardEntry);
  // Intentionally NOT invalidating the cache here. The home page fires this
  // self-sync write on load (throttled ~10 min), and a blanket invalidation
  // nuked all three cache tiers every time — so the next /activity or
  // /leaderboard visit paid a fresh full-collection (~3.7k-doc) read. A user's
  // own rank being ≤15 min stale (the cache TTL) is harmless. Explicit admin /
  // data-reset flows still call invalidateLeaderboardCache() directly.
}

// ── Cached one-time fetch (replaces real-time subscription) ──

// Two scan tiers: guest (rules force the isPublic + hideFromGuests filters) and
// signed-in (one unfiltered scan). The signed-in "public only" view is derived
// from the unfiltered scan — it used to be its own where(isPublic==true) scan,
// so a session that visited home (all) and then /leaderboard, /player or
// /compare (public) re-read ~2,500 of the same docs.
let cachedEntriesGuest: LeaderboardEntry[] | null = null;
let cacheTimestampGuest = 0;
let cachedEntriesAll: LeaderboardEntry[] | null = null;
let cacheTimestampAll = 0;
let cachedEntriesPublic: LeaderboardEntry[] | null = null;
let cachedEntriesPublicSource: LeaderboardEntry[] | null = null;
// Concurrent callers (a page hook + the navbar popover mounting together)
// share one in-flight scan instead of each issuing their own.
let inflightAll: Promise<LeaderboardEntry[]> | null = null;
let inflightGuest: Promise<LeaderboardEntry[]> | null = null;
// 30 minutes — every entry point full-scans ~3.7k leaderboard docs, so the
// in-memory cache window is the main quota lever (leaderboards move slowly).
const CACHE_TTL = 30 * 60_000;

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

async function scanGuestEntries(): Promise<LeaderboardEntry[]> {
  if (inflightGuest) return inflightGuest;
  inflightGuest = (async () => {
    try {
      // Guest queries must include the hideFromGuests filter to satisfy Firestore rules
      const q = query(leaderboardCollection(), where("isPublic", "==", true), where("hideFromGuests", "==", false));
      const snapshot = await getDocs(q);
      cachedEntriesGuest = sanitizeEntries(snapshot.docs.map((d) => d.data() as LeaderboardEntry));
      cacheTimestampGuest = Date.now();
      return cachedEntriesGuest;
    } finally {
      inflightGuest = null;
    }
  })();
  return inflightGuest;
}

async function scanAllEntries(): Promise<LeaderboardEntry[]> {
  if (inflightAll) return inflightAll;
  inflightAll = (async () => {
    try {
      const snapshot = await getDocs(leaderboardCollection());
      cachedEntriesAll = sanitizeEntries(snapshot.docs.map((d) => d.data() as LeaderboardEntry));
      cacheTimestampAll = Date.now();
      return cachedEntriesAll;
    } finally {
      inflightAll = null;
    }
  })();
  return inflightAll;
}

// ── Compact snapshot tier ──
// netlify/functions/leaderboard-compactor.mts publishes the list/rank fields
// of every entry as a few sharded docs (community/_lb_auth*, _lb_guest*).
// Pages that never touch the per-hero/venue arrays read those (≤5 small
// reads) instead of scanning 2,300–3,800 docs. Missing/stale snapshot → the
// raw scan below, exactly as before.
type CompactTier = "guest" | "auth";
const compactCache: Record<CompactTier, { entries: LeaderboardEntry[]; publicView: LeaderboardEntry[] | null; ts: number } | null> = {
  guest: null,
  auth: null,
};
const compactInflight: Record<CompactTier, Promise<LeaderboardEntry[] | null> | null> = { guest: null, auth: null };
// A self-sync that happened before the tier was loaded (the /import tab never
// loads the leaderboard) is kept here and applied on the next load.
const pendingOwn: Record<CompactTier, LeaderboardEntry | null> = { guest: null, auth: null };

/** Merge one user's row into a tier's list; a snapshot row that is already
 *  newer than `fresh` wins. Returns the same array when nothing changes. */
function applyOwnRow(tier: CompactTier, entries: LeaderboardEntry[], fresh: LeaderboardEntry): LeaderboardEntry[] {
  if (tier === "guest" && (fresh.isPublic !== true || fresh.hideFromGuests === true)) {
    return entries.some((e) => e.userId === fresh.userId) ? entries.filter((e) => e.userId !== fresh.userId) : entries;
  }
  const idx = entries.findIndex((e) => e.userId === fresh.userId);
  if (idx !== -1 && (entries[idx].updatedAt ?? "") >= (fresh.updatedAt ?? "")) return entries;
  const next = entries.slice();
  if (idx === -1) next.push(fresh);
  else next[idx] = fresh;
  return next;
}

async function loadCompactTier(tier: CompactTier): Promise<LeaderboardEntry[] | null> {
  const hit = compactCache[tier];
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.entries;
  if (compactInflight[tier]) return compactInflight[tier];
  const p = (async () => {
    try {
      const raw = await readCompactLeaderboard(tier === "auth");
      if (!raw) return null;
      let entries = sanitizeEntries(raw);
      // The raw scan always reflected the signed-in user's own latest doc on a
      // fresh load; the snapshot lags a compactor cycle. Overlay their live doc
      // (one read) so "my ranks" after an import are current on reload too.
      const uid = tier === "auth" ? auth.currentUser?.uid : undefined;
      if (uid) {
        try {
          const own = await getDoc(doc(leaderboardCollection(), uid));
          if (own.exists()) {
            const [fresh] = sanitizeEntries([own.data() as LeaderboardEntry]);
            if (fresh) entries = applyOwnRow(tier, entries, fresh);
          }
        } catch {
          /* rules/network — the snapshot row stands */
        }
      }
      const stashed = pendingOwn[tier];
      if (stashed) {
        entries = applyOwnRow(tier, entries, stashed);
        pendingOwn[tier] = null;
      }
      compactCache[tier] = { entries, publicView: null, ts: Date.now() };
      return entries;
    } catch {
      return null;
    } finally {
      compactInflight[tier] = null;
    }
  })();
  compactInflight[tier] = p;
  return p;
}

/** Replace (or add) one user's row in the compact caches after a self-sync;
 *  tiers not loaded yet remember it for their next load. */
export function patchOwnCompactEntry(entry: LeaderboardEntry): void {
  if (!entry?.userId) return;
  const [fresh] = sanitizeEntries([{ ...entry }]);
  if (!fresh) return;
  for (const tier of ["guest", "auth"] as CompactTier[]) {
    const hit = compactCache[tier];
    if (!hit) {
      pendingOwn[tier] = fresh;
      continue;
    }
    hit.entries = applyOwnRow(tier, hit.entries, fresh);
    hit.publicView = null;
  }
}

const recentCache = new Map<string, { entries: LeaderboardEntry[]; ts: number }>();
/** Further back than this the full scan is the better read: it isn't much longer,
 *  and every other window can use it. */
const RECENT_DAYS = 120;

/**
 * Entries updated since a date (YYYY-MM-DD), for pages that only look at matches
 * played from then on: a match is always imported after it was played. About 90
 * docs for a week instead of a 2,300–3,800-doc scan.
 */
async function loadRecentEntries(since: string, isAuthenticated: boolean): Promise<LeaderboardEntry[]> {
  const key = `${isAuthenticated ? "auth" : "guest"}|${since}`;
  const hit = recentCache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.entries;
  // From a day earlier: match dates are the event's own, updatedAt is UTC.
  const from = new Date(Date.parse(since) - 24 * 60 * 60_000).toISOString();
  const guestFilters = isAuthenticated ? [] : [where("isPublic", "==", true), where("hideFromGuests", "==", false)];
  const snapshot = await getDocs(query(leaderboardCollection(), ...guestFilters, where("updatedAt", ">=", from)));
  const entries = sanitizeEntries(snapshot.docs.map((d) => d.data() as LeaderboardEntry));
  // In the full scan's order, so heroes that tie rank the same either way.
  entries.sort((a, b) => (a.userId < b.userId ? -1 : 1));
  recentCache.set(key, { entries, ts: Date.now() });
  return entries;
}

export interface GetLeaderboardOptions {
  /** Read the compactor's snapshot (list/rank fields only) and fall back to
   *  the full scan when it is missing or stale. */
  compact?: boolean;
  /** Only entries updated since this date (YYYY-MM-DD), which covers every
   *  match played since then. More than 120 days back it returns all of them. */
  since?: string;
}

export async function getLeaderboardEntries(
  includePrivate = false,
  isAuthenticated = true,
  options: GetLeaderboardOptions = {},
): Promise<LeaderboardEntry[]> {
  const now = Date.now();

  if (options.compact) {
    const tier: CompactTier = isAuthenticated ? "auth" : "guest";
    const entries = await loadCompactTier(tier);
    if (entries) {
      if (includePrivate || tier === "guest") return entries;
      const hit = compactCache[tier]!;
      if (!hit.publicView) hit.publicView = entries.filter((e) => e.isPublic === true);
      return hit.publicView;
    }
    // no snapshot yet / stale / unreadable → raw scan
  }

  const scanned = isAuthenticated ? now - cacheTimestampAll < CACHE_TTL : now - cacheTimestampGuest < CACHE_TTL;
  if (options.since && options.since >= localDateStr(RECENT_DAYS) && !scanned) {
    try {
      const recent = await loadRecentEntries(options.since, isAuthenticated);
      return includePrivate ? recent : recent.filter((e) => e.isPublic === true);
    } catch (e) {
      // The guest query needs an index of its own (firestore.indexes.json).
      console.warn("Recent leaderboard entries unavailable, reading all of them:", e);
    }
  }

  // includePrivate only means anything with auth: an unfiltered scan from a
  // guest can't satisfy the per-doc hideFromGuests rule, so Firestore denies
  // the whole query — pages passing includePrivate=true (home, /meta,
  // /activity) silently rendered EMPTY community data for guests.
  if (!isAuthenticated) {
    if (cachedEntriesGuest && now - cacheTimestampGuest < CACHE_TTL) {
      return cachedEntriesGuest;
    }
    return scanGuestEntries();
  }

  const all =
    cachedEntriesAll && now - cacheTimestampAll < CACHE_TTL ? cachedEntriesAll : await scanAllEntries();
  if (includePrivate) return all;

  // Public-only view of the same scan (same predicate as the former
  // where("isPublic", "==", true) query). Memoized per scan so callers get a
  // stable array identity between renders.
  if (!cachedEntriesPublic || cachedEntriesPublicSource !== all) {
    cachedEntriesPublic = all.filter((e) => e.isPublic === true);
    cachedEntriesPublicSource = all;
  }
  return cachedEntriesPublic;
}

export function invalidateLeaderboardCache() {
  cachedEntriesGuest = null;
  cacheTimestampGuest = 0;
  cachedEntriesAll = null;
  cacheTimestampAll = 0;
  cachedEntriesPublic = null;
  cachedEntriesPublicSource = null;
  recentCache.clear();
  compactCache.guest = null;
  compactCache.auth = null;
}

/** Look up a userId from leaderboard by stale username or display name. */
export async function findUserIdByStaleUsername(name: string): Promise<string | null> {
  // Try matching by username field (handles stale/changed usernames)
  const qUser = query(leaderboardCollection(), where("username", "==", name));
  const snapUser = await getDocs(qUser);
  if (!snapUser.empty) return (snapUser.docs[0].data() as LeaderboardEntry).userId;

  // Try matching by display name
  const qName = query(leaderboardCollection(), where("displayName", "==", name));
  const snapName = await getDocs(qName);
  if (!snapName.empty) return (snapName.docs[0].data() as LeaderboardEntry).userId;

  return null;
}
