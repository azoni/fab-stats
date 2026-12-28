import type { MatchRecord, HeroStats, OverallStats, OpponentStats, Achievement } from "@/types";
import { MatchResult, GameFormat } from "@/types";
import { computeEventStats, computePlayoffFinishes, getAttendedEventType, isRatedMatch, type PlayoffFinish } from "@/lib/stats";
import type { FaBdokuStats } from "@/lib/fabdoku/types";
import type { HeroGuesserStats } from "@/lib/heroguesser/types";
import type { MatchupManiaStats } from "@/lib/matchupmania/types";
import type { TriviaStats } from "@/lib/trivia/types";
import type { TimelineStats } from "@/lib/timeline/types";
import type { CrosswordStats } from "@/lib/crossword/types";
import type { ConnectionsStats } from "@/lib/connections/types";
import type { RampageStats } from "@/lib/rhinarsrampage/types";
import type { KnockoutStats } from "@/lib/kayosknockout/types";
import type { BrawlStats } from "@/lib/brutebrawl/types";
import type { NinjaComboStats } from "@/lib/ninjacombo/types";
import type { ShadowStrikeStats } from "@/lib/shadowstrike/types";
import type { BladeDashStats } from "@/lib/bladedash/types";

/** Late-added game stats + daily-streak input, passed as one bag so
 *  evaluateAchievements/getAchievementProgress call sites stay stable. */
export interface ExtraGameStats {
  rampageStats?: RampageStats;
  knockoutStats?: KnockoutStats;
  brawlStats?: BrawlStats;
  ninjaComboStats?: NinjaComboStats;
  shadowStrikeStats?: ShadowStrikeStats;
  bladeDashStats?: BladeDashStats;
  /** Consecutive days with at least one daily game completed (server + local union). */
  gameDayStreak?: number;
}

/** Expensive per-evaluation derivations, computed at most once per context.
 *  The context is built fresh for every evaluateAchievements /
 *  getAchievementProgress call, so nothing here can go stale. Before this,
 *  hasChampionFinish & co. re-ran computeEventStats + computePlayoffFinishes
 *  over ALL matches on every call (~240 full passes per profile render), and
 *  the six "Collector" achievements each re-ran all 180 core checks. */
interface DerivedCache {
  finishes?: PlayoffFinish[];
  eventTypeStats?: Map<string, { count: number; wins: number; distinct: Set<string> }>;
  coreEarned?: number;
  ratedCount?: number;
}

interface CheckContext extends ExtraGameStats {
  matches: MatchRecord[];
  overall: OverallStats;
  heroStats: HeroStats[];
  opponentStats: OpponentStats[];
  kudosCounts?: Record<string, number>;
  kudosGivenCounts?: Record<string, number>;
  fabdokuStats?: FaBdokuStats;
  fabdokuCardStats?: FaBdokuStats;
  crosswordStats?: CrosswordStats;
  heroGuesserStats?: HeroGuesserStats;
  matchupManiaStats?: MatchupManiaStats;
  triviaStats?: TriviaStats;
  timelineStats?: TimelineStats;
  connectionsStats?: ConnectionsStats;
  _derived?: DerivedCache;
}

function derived(ctx: CheckContext): DerivedCache {
  if (!ctx._derived) ctx._derived = {};
  return ctx._derived;
}

function getFinishes(ctx: CheckContext): PlayoffFinish[] {
  const d = derived(ctx);
  if (!d.finishes) d.finishes = computePlayoffFinishes(computeEventStats(ctx.matches));
  return d.finishes;
}

function eventTypeStats(ctx: CheckContext, type: string): { count: number; wins: number; distinct: Set<string> } | undefined {
  const d = derived(ctx);
  if (!d.eventTypeStats) {
    const map = new Map<string, { count: number; wins: number; distinct: Set<string> }>();
    for (const m of ctx.matches) {
      const t = getAttendedEventType(m);
      let rec = map.get(t);
      if (!rec) {
        rec = { count: 0, wins: 0, distinct: new Set<string>() };
        map.set(t, rec);
      }
      rec.count++;
      if (m.result === MatchResult.Win) rec.wins++;
      rec.distinct.add(`${m.date}|${m.venue || ""}`);
    }
    d.eventTypeStats = map;
  }
  return d.eventTypeStats.get(type);
}

function ratedCount(ctx: CheckContext): number {
  const d = derived(ctx);
  d.ratedCount ??= ctx.matches.filter(isRatedMatch).length;
  return d.ratedCount;
}

interface AchievementProgress {
  current: number;
  target: number;
}

interface AchievementDef extends Achievement {
  check: (ctx: CheckContext) => boolean;
  progress?: (ctx: CheckContext) => AchievementProgress;
}

// ── Category game count helpers ──
function puzzleCount(ctx: CheckContext): number {
  return (
    (ctx.fabdokuStats?.gamesPlayed ?? 0) +
    (ctx.fabdokuCardStats?.gamesPlayed ?? 0) +
    (ctx.connectionsStats?.gamesPlayed ?? 0) +
    (ctx.crosswordStats?.gamesPlayed ?? 0)
  );
}
function knowledgeCount(ctx: CheckContext): number {
  return (ctx.heroGuesserStats?.gamesPlayed ?? 0) + (ctx.matchupManiaStats?.gamesPlayed ?? 0) + (ctx.triviaStats?.gamesPlayed ?? 0) + (ctx.timelineStats?.gamesPlayed ?? 0);
}
function fabdokuCount(ctx: CheckContext): number {
  return ctx.fabdokuStats?.gamesPlayed ?? 0;
}
function fabdokuCardCount(ctx: CheckContext): number {
  return ctx.fabdokuCardStats?.gamesPlayed ?? 0;
}
function crosswordCount(ctx: CheckContext): number {
  return ctx.crosswordStats?.gamesPlayed ?? 0;
}
function connectionsCount(ctx: CheckContext): number {
  return ctx.connectionsStats?.gamesPlayed ?? 0;
}
function heroGuesserCount(ctx: CheckContext): number {
  return ctx.heroGuesserStats?.gamesPlayed ?? 0;
}
function matchupManiaCount(ctx: CheckContext): number {
  return ctx.matchupManiaStats?.gamesPlayed ?? 0;
}
function triviaCount(ctx: CheckContext): number {
  return ctx.triviaStats?.gamesPlayed ?? 0;
}
function timelineCount(ctx: CheckContext): number {
  return ctx.timelineStats?.gamesPlayed ?? 0;
}
function kudosGivenTotal(ctx: CheckContext): number {
  const counts = ctx.kudosGivenCounts || {};
  if (typeof counts.total === "number") return counts.total;
  return (counts.props || 0) + (counts.good_sport || 0) + (counts.skilled || 0) + (counts.helpful || 0);
}
const TIER_THRESHOLDS = [1, 5, 10, 25, 50, 100, 250, 500, 1000] as const;
const TIER_RARITIES: Achievement["rarity"][] = ["common", "common", "uncommon", "uncommon", "rare", "rare", "epic", "legendary", "legendary"];

function tieredGameAchievements(
  prefix: string,
  label: string,
  gameLabel: string,
  icon: string,
  group: string,
  countFn: (ctx: CheckContext) => number,
): AchievementDef[] {
  const names = [
    `${label} Rookie`, `${label} Dabbler`, `${label} Fan`, `${label} Regular`,
    `${label} Veteran`, `${label} Addict`, `${label} Expert`, `${label} Master`, `${label} Legend`,
  ];
  return TIER_THRESHOLDS.map((n, i) => ({
    id: `${prefix}_${n}`,
    name: names[i],
    description: `Complete ${n} ${gameLabel}${n > 1 ? "s" : ""}`,
    category: "games" as const,
    icon,
    rarity: TIER_RARITIES[i],
    group,
    tier: i + 1,
    check: (ctx: CheckContext) => countFn(ctx) >= n,
    progress: (ctx: CheckContext) => ({ current: countFn(ctx), target: n }),
  }));
}

// Helper: count matches by event type (uses refined classification, not raw field)
function countEventType(ctx: CheckContext, type: string): number {
  return eventTypeStats(ctx, type)?.count ?? 0;
}

// Helper: count distinct events (by date + venue + eventType combos)
function countDistinctEvents(ctx: CheckContext, type: string): number {
  return eventTypeStats(ctx, type)?.distinct.size ?? 0;
}

// Helper: count wins by event type
function countEventTypeWins(ctx: CheckContext, type: string): number {
  return eventTypeStats(ctx, type)?.wins ?? 0;
}

// Helper: check if player won (champion finish) at a given event type
function hasChampionFinish(ctx: CheckContext, eventType: string): boolean {
  return getFinishes(ctx).some((f) => f.type === "champion" && f.eventType === eventType);
}

// Helper: count champion finishes at a given event type
function countChampionFinishes(ctx: CheckContext, eventType: string): number {
  return getFinishes(ctx).filter((f) => f.type === "champion" && f.eventType === eventType).length;
}

// Helper: check if player has a placement finish at a given event type
function hasPlacementFinish(ctx: CheckContext, eventType: string, placementType: string): boolean {
  return getFinishes(ctx).some((f) => f.type === placementType && f.eventType === eventType);
}

// Helper: hero stats excluding "Unknown"
function realHeroStats(ctx: CheckContext): HeroStats[] {
  return ctx.heroStats.filter((h) => h.heroName !== "Unknown");
}

const CORE_ACHIEVEMENTS: AchievementDef[] = [
  // ══════════════════════════════════════════
  // MATCH MILESTONES (tiered)
  // ══════════════════════════════════════════
  {
    id: "matches_1",
    name: "First Blood",
    description: "Log your first match",
    category: "milestone",
    icon: "drop",
    rarity: "common",
    group: "matches",
    tier: 1,
    check: (ctx) => ctx.matches.length >= 1,
    progress: (ctx) => ({ current: ctx.matches.length, target: 1 }),
  },
  {
    id: "matches_10",
    name: "Getting Started",
    description: "Log 10 matches",
    category: "milestone",
    icon: "list",
    rarity: "common",
    group: "matches",
    tier: 2,
    check: (ctx) => ctx.matches.length >= 10,
    progress: (ctx) => ({ current: ctx.matches.length, target: 10 }),
  },
  {
    id: "matches_50",
    name: "Dedicated",
    description: "Log 50 matches",
    category: "milestone",
    icon: "chart",
    rarity: "uncommon",
    group: "matches",
    tier: 3,
    check: (ctx) => ctx.matches.length >= 50,
    progress: (ctx) => ({ current: ctx.matches.length, target: 50 }),
  },
  {
    id: "matches_100",
    name: "Centurion",
    description: "Log 100 matches",
    category: "milestone",
    icon: "badge",
    rarity: "rare",
    group: "matches",
    tier: 4,
    check: (ctx) => ctx.matches.length >= 100,
    progress: (ctx) => ({ current: ctx.matches.length, target: 100 }),
  },
  {
    id: "matches_250",
    name: "Veteran",
    description: "Log 250 matches",
    category: "milestone",
    icon: "medal",
    rarity: "epic",
    group: "matches",
    tier: 5,
    check: (ctx) => ctx.matches.length >= 250,
    progress: (ctx) => ({ current: ctx.matches.length, target: 250 }),
  },
  {
    id: "matches_500",
    name: "Legend",
    description: "Log 500 matches",
    category: "milestone",
    icon: "pillar",
    rarity: "legendary",
    group: "matches",
    tier: 6,
    check: (ctx) => ctx.matches.length >= 500,
    progress: (ctx) => ({ current: ctx.matches.length, target: 500 }),
  },
  {
    id: "matches_1000",
    name: "Warlord",
    description: "Log 1,000 matches",
    category: "milestone",
    icon: "crown",
    rarity: "legendary",
    group: "matches",
    tier: 7,
    check: (ctx) => ctx.matches.length >= 1000,
    progress: (ctx) => ({ current: ctx.matches.length, target: 1000 }),
  },
  {
    id: "matches_2500",
    name: "Living Legend",
    description: "Log 2,500 matches",
    category: "milestone",
    icon: "gem",
    rarity: "legendary",
    group: "matches",
    tier: 8,
    check: (ctx) => ctx.matches.length >= 2500,
    progress: (ctx) => ({ current: ctx.matches.length, target: 2500 }),
  },
  {
    id: "matches_5000",
    name: "Flesh and Blood",
    description: "Log 5,000 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "matches",
    tier: 9,
    check: (ctx) => ctx.matches.length >= 5000,
    progress: (ctx) => ({ current: ctx.matches.length, target: 5000 }),
  },
  {
    id: "matches_7500",
    name: "Immortal",
    description: "Log 7,500 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "matches",
    tier: 10,
    check: (ctx) => ctx.matches.length >= 7500,
    progress: (ctx) => ({ current: ctx.matches.length, target: 7500 }),
  },
  {
    id: "matches_10000",
    name: "Eternal",
    description: "Log 10,000 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "matches",
    tier: 11,
    check: (ctx) => ctx.matches.length >= 10000,
    progress: (ctx) => ({ current: ctx.matches.length, target: 10000 }),
  },

  // ══════════════════════════════════════════
  // WIN MILESTONES (tiered)
  // ══════════════════════════════════════════
  {
    id: "wins_1",
    name: "Victorious",
    description: "Win your first match",
    category: "milestone",
    icon: "check",
    rarity: "common",
    group: "wins",
    tier: 1,
    check: (ctx) => ctx.overall.totalWins >= 1,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 1 }),
  },
  {
    id: "wins_10",
    name: "On a Roll",
    description: "Win 10 matches",
    category: "milestone",
    icon: "flame",
    rarity: "common",
    group: "wins",
    tier: 2,
    check: (ctx) => ctx.overall.totalWins >= 10,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 10 }),
  },
  {
    id: "wins_50",
    name: "Battle Tested",
    description: "Win 50 matches",
    category: "milestone",
    icon: "swords",
    rarity: "uncommon",
    group: "wins",
    tier: 3,
    check: (ctx) => ctx.overall.totalWins >= 50,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 50 }),
  },
  {
    id: "wins_100",
    name: "Champion",
    description: "Win 100 matches",
    category: "milestone",
    icon: "crown",
    rarity: "rare",
    group: "wins",
    tier: 4,
    check: (ctx) => ctx.overall.totalWins >= 100,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 100 }),
  },
  {
    id: "wins_250",
    name: "Conqueror",
    description: "Win 250 matches",
    category: "milestone",
    icon: "trophy",
    rarity: "epic",
    group: "wins",
    tier: 5,
    check: (ctx) => ctx.overall.totalWins >= 250,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 250 }),
  },
  {
    id: "wins_500",
    name: "Dominator",
    description: "Win 500 matches",
    category: "milestone",
    icon: "gem",
    rarity: "legendary",
    group: "wins",
    tier: 6,
    check: (ctx) => ctx.overall.totalWins >= 500,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 500 }),
  },
  {
    id: "wins_1000",
    name: "Apex Predator",
    description: "Win 1,000 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "wins",
    tier: 7,
    check: (ctx) => ctx.overall.totalWins >= 1000,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 1000 }),
  },
  {
    id: "wins_2500",
    name: "Unbreakable",
    description: "Win 2,500 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "wins",
    tier: 8,
    check: (ctx) => ctx.overall.totalWins >= 2500,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 2500 }),
  },
  {
    id: "wins_5000",
    name: "Invincible",
    description: "Win 5,000 matches",
    category: "milestone",
    icon: "infinity",
    rarity: "legendary",
    group: "wins",
    tier: 9,
    check: (ctx) => ctx.overall.totalWins >= 5000,
    progress: (ctx) => ({ current: ctx.overall.totalWins, target: 5000 }),
  },

  // ══════════════════════════════════════════
  // STREAKS (tiered)
  // ══════════════════════════════════════════
  {
    id: "streak_3",
    name: "Hot Hand",
    description: "Achieve a 3-win streak",
    category: "streak",
    icon: "flame",
    rarity: "common",
    group: "streaks",
    tier: 1,
    check: (ctx) => ctx.overall.streaks.longestWinStreak >= 3,
    progress: (ctx) => ({ current: ctx.overall.streaks.longestWinStreak, target: 3 }),
  },
  {
    id: "streak_5",
    name: "On Fire",
    description: "Achieve a 5-win streak",
    category: "streak",
    icon: "star",
    rarity: "uncommon",
    group: "streaks",
    tier: 2,
    check: (ctx) => ctx.overall.streaks.longestWinStreak >= 5,
    progress: (ctx) => ({ current: ctx.overall.streaks.longestWinStreak, target: 5 }),
  },
  {
    id: "streak_10",
    name: "Unstoppable",
    description: "Achieve a 10-win streak",
    category: "streak",
    icon: "bolt",
    rarity: "rare",
    group: "streaks",
    tier: 3,
    check: (ctx) => ctx.overall.streaks.longestWinStreak >= 10,
    progress: (ctx) => ({ current: ctx.overall.streaks.longestWinStreak, target: 10 }),
  },
  {
    id: "streak_15",
    name: "Godlike",
    description: "Achieve a 15-win streak",
    category: "streak",
    icon: "gem",
    rarity: "epic",
    group: "streaks",
    tier: 4,
    check: (ctx) => ctx.overall.streaks.longestWinStreak >= 15,
    progress: (ctx) => ({ current: ctx.overall.streaks.longestWinStreak, target: 15 }),
  },
  {
    id: "streak_20",
    name: "Transcendent",
    description: "Achieve a 20-win streak",
    category: "streak",
    icon: "infinity",
    rarity: "legendary",
    group: "streaks",
    tier: 5,
    check: (ctx) => ctx.overall.streaks.longestWinStreak >= 20,
    progress: (ctx) => ({ current: ctx.overall.streaks.longestWinStreak, target: 20 }),
  },

  // ══════════════════════════════════════════
  // HERO MASTERY (tiered)
  // ══════════════════════════════════════════
  {
    id: "hero_loyalty",
    name: "Hero Loyalty",
    description: "Play 20+ matches with one hero",
    category: "mastery",
    icon: "shield",
    rarity: "uncommon",
    group: "hero_mastery",
    tier: 1,
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 20),
    progress: (ctx) => ({ current: Math.max(0, ...realHeroStats(ctx).map((h) => h.totalMatches)), target: 20 }),
  },
  {
    id: "hero_specialist",
    name: "Specialist",
    description: "Play 50+ matches with one hero",
    category: "mastery",
    icon: "target",
    rarity: "rare",
    group: "hero_mastery",
    tier: 2,
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 50),
    progress: (ctx) => ({ current: Math.max(0, ...realHeroStats(ctx).map((h) => h.totalMatches)), target: 50 }),
  },
  {
    id: "hero_devoted",
    name: "Devoted",
    description: "Play 100+ matches with one hero",
    category: "mastery",
    icon: "shield",
    rarity: "epic",
    group: "hero_mastery",
    tier: 3,
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 100),
    progress: (ctx) => ({ current: Math.max(0, ...realHeroStats(ctx).map((h) => h.totalMatches)), target: 100 }),
  },
  {
    id: "hero_one_trick",
    name: "One Trick",
    description: "Play 250+ matches with one hero",
    category: "mastery",
    icon: "target",
    rarity: "legendary",
    group: "hero_mastery",
    tier: 4,
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 250),
    progress: (ctx) => ({ current: Math.max(0, ...realHeroStats(ctx).map((h) => h.totalMatches)), target: 250 }),
  },
  {
    id: "hero_obsessed",
    name: "Obsessed",
    description: "Play 500+ matches with one hero",
    category: "mastery",
    icon: "target",
    rarity: "legendary",
    group: "hero_mastery",
    tier: 5,
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 500),
    progress: (ctx) => ({ current: Math.max(0, ...realHeroStats(ctx).map((h) => h.totalMatches)), target: 500 }),
  },

  // ══════════════════════════════════════════
  // HERO EXPLORATION (tiered)
  // ══════════════════════════════════════════
  {
    id: "heroes_3",
    name: "Explorer",
    description: "Play 3 different heroes",
    category: "exploration",
    icon: "compass",
    rarity: "common",
    group: "heroes_played",
    tier: 1,
    check: (ctx) => realHeroStats(ctx).length >= 3,
    progress: (ctx) => ({ current: realHeroStats(ctx).length, target: 3 }),
  },
  {
    id: "heroes_5",
    name: "Versatile",
    description: "Play 5 different heroes",
    category: "exploration",
    icon: "masks",
    rarity: "uncommon",
    group: "heroes_played",
    tier: 2,
    check: (ctx) => realHeroStats(ctx).length >= 5,
    progress: (ctx) => ({ current: realHeroStats(ctx).length, target: 5 }),
  },
  {
    id: "heroes_10",
    name: "Jack of All Trades",
    description: "Play 10 different heroes",
    category: "exploration",
    icon: "cards",
    rarity: "rare",
    group: "heroes_played",
    tier: 3,
    check: (ctx) => realHeroStats(ctx).length >= 10,
    progress: (ctx) => ({ current: realHeroStats(ctx).length, target: 10 }),
  },
  {
    id: "heroes_20",
    name: "Shapeshifter",
    description: "Play 20 different heroes",
    category: "exploration",
    icon: "masks",
    rarity: "epic",
    group: "heroes_played",
    tier: 4,
    check: (ctx) => realHeroStats(ctx).length >= 20,
    progress: (ctx) => ({ current: realHeroStats(ctx).length, target: 20 }),
  },
  {
    id: "heroes_30",
    name: "Collector",
    description: "Play 30 different heroes",
    category: "exploration",
    icon: "masks",
    rarity: "legendary",
    group: "heroes_played",
    tier: 5,
    check: (ctx) => realHeroStats(ctx).length >= 30,
    progress: (ctx) => ({ current: realHeroStats(ctx).length, target: 30 }),
  },

  // ══════════════════════════════════════════
  // OPPONENTS (tiered)
  // ══════════════════════════════════════════
  {
    id: "opponents_10",
    name: "Social Butterfly",
    description: "Play against 10 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "common",
    group: "opponents",
    tier: 1,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 10,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 10 }),
  },
  {
    id: "opponents_25",
    name: "Regular",
    description: "Play against 25 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "uncommon",
    group: "opponents",
    tier: 2,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 25,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 25 }),
  },
  {
    id: "opponents_50",
    name: "Community Pillar",
    description: "Play against 50 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "rare",
    group: "opponents",
    tier: 3,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 50,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 50 }),
  },
  {
    id: "opponents_100",
    name: "The Arena",
    description: "Play against 100 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "epic",
    group: "opponents",
    tier: 4,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 100,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 100 }),
  },
  {
    id: "opponents_150",
    name: "The Colosseum",
    description: "Play against 150 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "legendary",
    group: "opponents",
    tier: 5,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 150,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 150 }),
  },
  {
    id: "opponents_200",
    name: "Everyone Knows Your Name",
    description: "Play against 200 different opponents",
    category: "exploration",
    icon: "people",
    rarity: "legendary",
    group: "opponents",
    tier: 6,
    check: (ctx) => ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length >= 200,
    progress: (ctx) => ({ current: ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").length, target: 200 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: ARMORY (tiered)
  // ══════════════════════════════════════════
  {
    id: "armory_10",
    name: "Armory Regular",
    description: "Play 10 Armory matches",
    category: "exploration",
    icon: "shield",
    rarity: "common",
    group: "armory",
    tier: 1,
    check: (ctx) => countEventType(ctx, "Armory") >= 10,
    progress: (ctx) => ({ current: countEventType(ctx, "Armory"), target: 10 }),
  },
  {
    id: "armory_50",
    name: "Armory Veteran",
    description: "Play 50 Armory matches",
    category: "exploration",
    icon: "shield",
    rarity: "uncommon",
    group: "armory",
    tier: 2,
    check: (ctx) => countEventType(ctx, "Armory") >= 50,
    progress: (ctx) => ({ current: countEventType(ctx, "Armory"), target: 50 }),
  },
  {
    id: "armory_200",
    name: "Armory Legend",
    description: "Play 200 Armory matches",
    category: "exploration",
    icon: "shield",
    rarity: "rare",
    group: "armory",
    tier: 3,
    check: (ctx) => countEventType(ctx, "Armory") >= 200,
    progress: (ctx) => ({ current: countEventType(ctx, "Armory"), target: 200 }),
  },
  {
    id: "armory_500",
    name: "Armory Overlord",
    description: "Play 500 Armory matches",
    category: "exploration",
    icon: "shield",
    rarity: "legendary",
    group: "armory",
    tier: 4,
    check: (ctx) => countEventType(ctx, "Armory") >= 500,
    progress: (ctx) => ({ current: countEventType(ctx, "Armory"), target: 500 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: SKIRMISH (tiered)
  // ══════════════════════════════════════════
  {
    id: "skirmish_10",
    name: "Skirmisher",
    description: "Play 10 Skirmish matches",
    category: "exploration",
    icon: "swords",
    rarity: "common",
    group: "skirmish",
    tier: 1,
    check: (ctx) => countEventType(ctx, "Skirmish") >= 10,
    progress: (ctx) => ({ current: countEventType(ctx, "Skirmish"), target: 10 }),
  },
  {
    id: "skirmish_50",
    name: "Skirmish Veteran",
    description: "Play 50 Skirmish matches",
    category: "exploration",
    icon: "swords",
    rarity: "uncommon",
    group: "skirmish",
    tier: 2,
    check: (ctx) => countEventType(ctx, "Skirmish") >= 50,
    progress: (ctx) => ({ current: countEventType(ctx, "Skirmish"), target: 50 }),
  },
  {
    id: "skirmish_100",
    name: "Skirmish Legend",
    description: "Play 100 Skirmish matches",
    category: "exploration",
    icon: "swords",
    rarity: "rare",
    group: "skirmish",
    tier: 3,
    check: (ctx) => countEventType(ctx, "Skirmish") >= 100,
    progress: (ctx) => ({ current: countEventType(ctx, "Skirmish"), target: 100 }),
  },
  {
    id: "skirmish_200",
    name: "Skirmish Overlord",
    description: "Play 200 Skirmish matches",
    category: "exploration",
    icon: "swords",
    rarity: "epic",
    group: "skirmish",
    tier: 4,
    check: (ctx) => countEventType(ctx, "Skirmish") >= 200,
    progress: (ctx) => ({ current: countEventType(ctx, "Skirmish"), target: 200 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: PROQUEST (tiered)
  // ══════════════════════════════════════════
  {
    id: "pq_5",
    name: "Quester",
    description: "Play 5 ProQuest matches",
    category: "exploration",
    icon: "compass",
    rarity: "common",
    group: "proquest",
    tier: 1,
    check: (ctx) => countEventType(ctx, "ProQuest") >= 5,
    progress: (ctx) => ({ current: countEventType(ctx, "ProQuest"), target: 5 }),
  },
  {
    id: "pq_25",
    name: "Quest Veteran",
    description: "Play 25 ProQuest matches",
    category: "exploration",
    icon: "compass",
    rarity: "uncommon",
    group: "proquest",
    tier: 2,
    check: (ctx) => countEventType(ctx, "ProQuest") >= 25,
    progress: (ctx) => ({ current: countEventType(ctx, "ProQuest"), target: 25 }),
  },
  {
    id: "pq_75",
    name: "Quest Legend",
    description: "Play 75 ProQuest matches",
    category: "exploration",
    icon: "compass",
    rarity: "rare",
    group: "proquest",
    tier: 3,
    check: (ctx) => countEventType(ctx, "ProQuest") >= 75,
    progress: (ctx) => ({ current: countEventType(ctx, "ProQuest"), target: 75 }),
  },
  {
    id: "pq_150",
    name: "Quest Overlord",
    description: "Play 150 ProQuest matches",
    category: "exploration",
    icon: "compass",
    rarity: "epic",
    group: "proquest",
    tier: 4,
    check: (ctx) => countEventType(ctx, "ProQuest") >= 150,
    progress: (ctx) => ({ current: countEventType(ctx, "ProQuest"), target: 150 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: ROAD TO NATIONALS (tiered)
  // ══════════════════════════════════════════
  {
    id: "rtn_5",
    name: "Road Tripper",
    description: "Play 5 Road to Nationals matches",
    category: "exploration",
    icon: "trending",
    rarity: "common",
    group: "rtn",
    tier: 1,
    check: (ctx) => countEventType(ctx, "Road to Nationals") >= 5,
    progress: (ctx) => ({ current: countEventType(ctx, "Road to Nationals"), target: 5 }),
  },
  {
    id: "rtn_25",
    name: "Road Warrior",
    description: "Play 25 Road to Nationals matches",
    category: "exploration",
    icon: "trending",
    rarity: "uncommon",
    group: "rtn",
    tier: 2,
    check: (ctx) => countEventType(ctx, "Road to Nationals") >= 25,
    progress: (ctx) => ({ current: countEventType(ctx, "Road to Nationals"), target: 25 }),
  },
  {
    id: "rtn_75",
    name: "Road Legend",
    description: "Play 75 Road to Nationals matches",
    category: "exploration",
    icon: "trending",
    rarity: "rare",
    group: "rtn",
    tier: 3,
    check: (ctx) => countEventType(ctx, "Road to Nationals") >= 75,
    progress: (ctx) => ({ current: countEventType(ctx, "Road to Nationals"), target: 75 }),
  },
  {
    id: "rtn_150",
    name: "Road Overlord",
    description: "Play 150 Road to Nationals matches",
    category: "exploration",
    icon: "trending",
    rarity: "epic",
    group: "rtn",
    tier: 4,
    check: (ctx) => countEventType(ctx, "Road to Nationals") >= 150,
    progress: (ctx) => ({ current: countEventType(ctx, "Road to Nationals"), target: 150 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: BATTLE HARDENED (tiered)
  // ══════════════════════════════════════════
  {
    id: "bh_1",
    name: "Battle Ready",
    description: "Attend a Battle Hardened",
    category: "exploration",
    icon: "sword",
    rarity: "uncommon",
    group: "battle_hardened",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "Battle Hardened") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battle Hardened"), target: 1 }),
  },
  {
    id: "bh_3",
    name: "Hardened",
    description: "Attend 3 Battle Hardened events",
    category: "exploration",
    icon: "sword",
    rarity: "rare",
    group: "battle_hardened",
    tier: 2,
    check: (ctx) => countDistinctEvents(ctx, "Battle Hardened") >= 3,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battle Hardened"), target: 3 }),
  },
  {
    id: "bh_5",
    name: "Battle Scarred",
    description: "Attend 5 Battle Hardened events",
    category: "exploration",
    icon: "sword",
    rarity: "epic",
    group: "battle_hardened",
    tier: 3,
    check: (ctx) => countDistinctEvents(ctx, "Battle Hardened") >= 5,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battle Hardened"), target: 5 }),
  },
  {
    id: "bh_10",
    name: "War Machine",
    description: "Attend 10 Battle Hardened events",
    category: "exploration",
    icon: "sword",
    rarity: "legendary",
    group: "battle_hardened",
    tier: 4,
    check: (ctx) => countDistinctEvents(ctx, "Battle Hardened") >= 10,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battle Hardened"), target: 10 }),
  },
  {
    id: "bh_15",
    name: "Battle Forged",
    description: "Attend 15 Battle Hardened events",
    category: "exploration",
    icon: "sword",
    rarity: "legendary",
    group: "battle_hardened",
    tier: 5,
    check: (ctx) => countDistinctEvents(ctx, "Battle Hardened") >= 15,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battle Hardened"), target: 15 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: BATTLEGROUNDS (tiered)
  // ══════════════════════════════════════════
  {
    id: "bg_1",
    name: "Into the Grounds",
    description: "Attend a Battlegrounds",
    category: "exploration",
    icon: "shield",
    rarity: "uncommon",
    group: "battlegrounds",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "Battlegrounds") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battlegrounds"), target: 1 }),
  },
  {
    id: "bg_3",
    name: "Battleground Regular",
    description: "Attend 3 Battlegrounds events",
    category: "exploration",
    icon: "shield",
    rarity: "rare",
    group: "battlegrounds",
    tier: 2,
    check: (ctx) => countDistinctEvents(ctx, "Battlegrounds") >= 3,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battlegrounds"), target: 3 }),
  },
  {
    id: "bg_5",
    name: "Battleground Veteran",
    description: "Attend 5 Battlegrounds events",
    category: "exploration",
    icon: "shield",
    rarity: "epic",
    group: "battlegrounds",
    tier: 3,
    check: (ctx) => countDistinctEvents(ctx, "Battlegrounds") >= 5,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battlegrounds"), target: 5 }),
  },
  {
    id: "bg_10",
    name: "Master of the Grounds",
    description: "Attend 10 Battlegrounds events",
    category: "exploration",
    icon: "shield",
    rarity: "legendary",
    group: "battlegrounds",
    tier: 4,
    check: (ctx) => countDistinctEvents(ctx, "Battlegrounds") >= 10,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Battlegrounds"), target: 10 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: THE CALLING (tiered)
  // ══════════════════════════════════════════
  {
    id: "calling_1",
    name: "Answering the Call",
    description: "Attend a Calling",
    category: "exploration",
    icon: "horn",
    rarity: "uncommon",
    group: "calling",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "The Calling") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "The Calling"), target: 1 }),
  },
  {
    id: "calling_3",
    name: "Called",
    description: "Attend 3 Callings",
    category: "exploration",
    icon: "horn",
    rarity: "rare",
    group: "calling",
    tier: 2,
    check: (ctx) => countDistinctEvents(ctx, "The Calling") >= 3,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "The Calling"), target: 3 }),
  },
  {
    id: "calling_5",
    name: "Devoted Warrior",
    description: "Attend 5 Callings",
    category: "exploration",
    icon: "horn",
    rarity: "epic",
    group: "calling",
    tier: 3,
    check: (ctx) => countDistinctEvents(ctx, "The Calling") >= 5,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "The Calling"), target: 5 }),
  },
  {
    id: "calling_10",
    name: "Herald",
    description: "Attend 10 Callings",
    category: "exploration",
    icon: "horn",
    rarity: "legendary",
    group: "calling",
    tier: 4,
    check: (ctx) => countDistinctEvents(ctx, "The Calling") >= 10,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "The Calling"), target: 10 }),
  },
  {
    id: "calling_15",
    name: "Voice of the Calling",
    description: "Attend 15 Callings",
    category: "exploration",
    icon: "horn",
    rarity: "legendary",
    group: "calling",
    tier: 5,
    check: (ctx) => countDistinctEvents(ctx, "The Calling") >= 15,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "The Calling"), target: 15 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: NATIONALS (tiered)
  // ══════════════════════════════════════════
  {
    id: "nats_1",
    name: "National Pride",
    description: "Attend a Nationals",
    category: "exploration",
    icon: "flag",
    rarity: "rare",
    group: "nationals",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "Nationals") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Nationals"), target: 1 }),
  },
  {
    id: "nats_3",
    name: "National Treasure",
    description: "Attend 3 Nationals",
    category: "exploration",
    icon: "flag",
    rarity: "epic",
    group: "nationals",
    tier: 2,
    check: (ctx) => countDistinctEvents(ctx, "Nationals") >= 3,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Nationals"), target: 3 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: PRO TOUR (tiered)
  // ══════════════════════════════════════════
  {
    id: "pt_1",
    name: "Pro Tour Player",
    description: "Attend a Pro Tour",
    category: "exploration",
    icon: "star",
    rarity: "epic",
    group: "protour",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "Pro Tour") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Pro Tour"), target: 1 }),
  },
  {
    id: "pt_3",
    name: "Tour Veteran",
    description: "Attend 3 Pro Tours",
    category: "exploration",
    icon: "star",
    rarity: "legendary",
    group: "protour",
    tier: 2,
    check: (ctx) => countDistinctEvents(ctx, "Pro Tour") >= 3,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Pro Tour"), target: 3 }),
  },

  // ══════════════════════════════════════════
  // EVENT TYPE: WORLDS
  // ══════════════════════════════════════════
  {
    id: "worlds_1",
    name: "World Stage",
    description: "Attend a World Championship",
    category: "exploration",
    icon: "globe",
    rarity: "legendary",
    group: "worlds",
    tier: 1,
    check: (ctx) => countDistinctEvents(ctx, "Worlds") >= 1,
    progress: (ctx) => ({ current: countDistinctEvents(ctx, "Worlds"), target: 1 }),
  },

  // ══════════════════════════════════════════
  // EVENT CHAMPION ACHIEVEMENTS
  // ══════════════════════════════════════════
  {
    id: "champion_worlds",
    name: "World Champion",
    description: "Win a World Championship",
    category: "milestone",
    icon: "globe",
    rarity: "legendary",
    check: (ctx) => hasChampionFinish(ctx, "Worlds"),
  },
  {
    id: "champion_protour",
    name: "Pro Tour Champion",
    description: "Win a Pro Tour",
    category: "milestone",
    icon: "star",
    rarity: "legendary",
    check: (ctx) => hasChampionFinish(ctx, "Pro Tour"),
  },
  {
    id: "champion_nationals",
    name: "National Champion",
    description: "Win a Nationals",
    category: "milestone",
    icon: "flag",
    rarity: "legendary",
    check: (ctx) => hasChampionFinish(ctx, "Nationals"),
  },
  {
    id: "champion_calling",
    name: "Calling Champion",
    description: "Win a Calling",
    category: "milestone",
    icon: "horn",
    rarity: "epic",
    check: (ctx) => hasChampionFinish(ctx, "The Calling"),
  },
  {
    id: "champion_bh",
    name: "Battle Hardened Champion",
    description: "Win a Battle Hardened",
    category: "milestone",
    icon: "sword",
    rarity: "epic",
    check: (ctx) => hasChampionFinish(ctx, "Battle Hardened"),
  },
  {
    id: "champion_bg",
    name: "Battlegrounds Champion",
    description: "Win a Battlegrounds",
    category: "milestone",
    icon: "shield",
    rarity: "epic",
    check: (ctx) => hasChampionFinish(ctx, "Battlegrounds"),
  },
  {
    id: "champion_pq",
    name: "ProQuest Champion",
    description: "Win a ProQuest",
    category: "milestone",
    icon: "compass",
    rarity: "rare",
    check: (ctx) => hasChampionFinish(ctx, "ProQuest"),
  },
  {
    id: "champion_skirmish",
    name: "Skirmish Champion",
    description: "Win a Skirmish",
    category: "milestone",
    icon: "swords",
    rarity: "uncommon",
    check: (ctx) => hasChampionFinish(ctx, "Skirmish"),
  },
  {
    id: "champion_rtn",
    name: "Road to Nationals Champion",
    description: "Win a Road to Nationals",
    category: "milestone",
    icon: "trending",
    rarity: "rare",
    check: (ctx) => hasChampionFinish(ctx, "Road to Nationals"),
  },

  // ══════════════════════════════════════════
  // PLACEMENT ACHIEVEMENTS (Finalist / Top 4 / Top 8)
  // ══════════════════════════════════════════
  // Skirmish
  {
    id: "finalist_skirmish",
    name: "Skirmish Finalist",
    description: "Finish as runner-up at a Skirmish",
    category: "milestone",
    icon: "swords",
    rarity: "common",
    check: (ctx) => hasPlacementFinish(ctx, "Skirmish", "finalist"),
  },
  // Road to Nationals
  {
    id: "finalist_rtn",
    name: "Road to Nationals Finalist",
    description: "Finish as runner-up at a Road to Nationals",
    category: "milestone",
    icon: "trending",
    rarity: "uncommon",
    check: (ctx) => hasPlacementFinish(ctx, "Road to Nationals", "finalist"),
  },
  // ProQuest
  {
    id: "top4_pq",
    name: "ProQuest Top 4",
    description: "Finish Top 4 at a ProQuest",
    category: "milestone",
    icon: "compass",
    rarity: "uncommon",
    check: (ctx) => hasPlacementFinish(ctx, "ProQuest", "top4"),
  },
  {
    id: "finalist_pq",
    name: "ProQuest Finalist",
    description: "Finish as runner-up at a ProQuest",
    category: "milestone",
    icon: "compass",
    rarity: "rare",
    check: (ctx) => hasPlacementFinish(ctx, "ProQuest", "finalist"),
  },
  // Battle Hardened
  // Battlegrounds
  {
    id: "top8_bg",
    name: "Battlegrounds Top 8",
    description: "Finish Top 8 at a Battlegrounds",
    category: "milestone",
    icon: "shield",
    rarity: "uncommon",
    check: (ctx) => hasPlacementFinish(ctx, "Battlegrounds", "top8"),
  },
  {
    id: "top4_bg",
    name: "Battlegrounds Top 4",
    description: "Finish Top 4 at a Battlegrounds",
    category: "milestone",
    icon: "shield",
    rarity: "rare",
    check: (ctx) => hasPlacementFinish(ctx, "Battlegrounds", "top4"),
  },
  {
    id: "finalist_bg",
    name: "Battlegrounds Finalist",
    description: "Finish as runner-up at a Battlegrounds",
    category: "milestone",
    icon: "shield",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "Battlegrounds", "finalist"),
  },
  // Battle Hardened
  {
    id: "top8_bh",
    name: "Battle Hardened Top 8",
    description: "Finish Top 8 at a Battle Hardened",
    category: "milestone",
    icon: "sword",
    rarity: "uncommon",
    check: (ctx) => hasPlacementFinish(ctx, "Battle Hardened", "top8"),
  },
  {
    id: "top4_bh",
    name: "Battle Hardened Top 4",
    description: "Finish Top 4 at a Battle Hardened",
    category: "milestone",
    icon: "sword",
    rarity: "rare",
    check: (ctx) => hasPlacementFinish(ctx, "Battle Hardened", "top4"),
  },
  {
    id: "finalist_bh",
    name: "Battle Hardened Finalist",
    description: "Finish as runner-up at a Battle Hardened",
    category: "milestone",
    icon: "sword",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "Battle Hardened", "finalist"),
  },
  // The Calling
  {
    id: "top8_calling",
    name: "Calling Top 8",
    description: "Finish Top 8 at a Calling",
    category: "milestone",
    icon: "horn",
    rarity: "rare",
    check: (ctx) => hasPlacementFinish(ctx, "The Calling", "top8"),
  },
  {
    id: "top4_calling",
    name: "Calling Top 4",
    description: "Finish Top 4 at a Calling",
    category: "milestone",
    icon: "horn",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "The Calling", "top4"),
  },
  {
    id: "finalist_calling",
    name: "Calling Finalist",
    description: "Finish as runner-up at a Calling",
    category: "milestone",
    icon: "horn",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "The Calling", "finalist"),
  },
  // Nationals
  {
    id: "top8_nationals",
    name: "Nationals Top 8",
    description: "Finish Top 8 at a Nationals",
    category: "milestone",
    icon: "flag",
    rarity: "rare",
    check: (ctx) => hasPlacementFinish(ctx, "Nationals", "top8"),
  },
  {
    id: "top4_nationals",
    name: "Nationals Top 4",
    description: "Finish Top 4 at a Nationals",
    category: "milestone",
    icon: "flag",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "Nationals", "top4"),
  },
  {
    id: "finalist_nationals",
    name: "Nationals Finalist",
    description: "Finish as runner-up at a Nationals",
    category: "milestone",
    icon: "flag",
    rarity: "legendary",
    check: (ctx) => hasPlacementFinish(ctx, "Nationals", "finalist"),
  },
  // Pro Tour
  {
    id: "top8_protour",
    name: "Pro Tour Top 8",
    description: "Finish Top 8 at a Pro Tour",
    category: "milestone",
    icon: "star",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "Pro Tour", "top8"),
  },
  {
    id: "top4_protour",
    name: "Pro Tour Top 4",
    description: "Finish Top 4 at a Pro Tour",
    category: "milestone",
    icon: "star",
    rarity: "legendary",
    check: (ctx) => hasPlacementFinish(ctx, "Pro Tour", "top4"),
  },
  {
    id: "finalist_protour",
    name: "Pro Tour Finalist",
    description: "Finish as runner-up at a Pro Tour",
    category: "milestone",
    icon: "star",
    rarity: "legendary",
    check: (ctx) => hasPlacementFinish(ctx, "Pro Tour", "finalist"),
  },
  // Worlds
  {
    id: "top8_worlds",
    name: "Worlds Top 8",
    description: "Finish Top 8 at a World Championship",
    category: "milestone",
    icon: "globe",
    rarity: "epic",
    check: (ctx) => hasPlacementFinish(ctx, "Worlds", "top8"),
  },
  {
    id: "top4_worlds",
    name: "Worlds Top 4",
    description: "Finish Top 4 at a World Championship",
    category: "milestone",
    icon: "globe",
    rarity: "legendary",
    check: (ctx) => hasPlacementFinish(ctx, "Worlds", "top4"),
  },
  {
    id: "finalist_worlds",
    name: "Worlds Finalist",
    description: "Finish as runner-up at a World Championship",
    category: "milestone",
    icon: "globe",
    rarity: "legendary",
    check: (ctx) => hasPlacementFinish(ctx, "Worlds", "finalist"),
  },

  // ══════════════════════════════════════════
  // HERO MASTERY (single)
  // ══════════════════════════════════════════
  {
    id: "hero_master",
    name: "Hero Master",
    description: "Win 60%+ with a hero over 30+ matches",
    category: "mastery",
    icon: "trophy",
    rarity: "epic",
    check: (ctx) => realHeroStats(ctx).some((h) => h.totalMatches >= 30 && h.winRate >= 60),
    progress: (ctx) => {
      const best = realHeroStats(ctx).filter((h) => h.totalMatches >= 10).sort((a, b) => b.winRate - a.winRate)[0];
      return { current: best ? Math.min(best.totalMatches, 30) : 0, target: 30 };
    },
  },

  // ══════════════════════════════════════════
  // FORMAT VARIETY (singles)
  // ══════════════════════════════════════════
  {
    id: "format_hopper",
    name: "Format Hopper",
    description: "Play in 3+ different formats",
    category: "exploration",
    icon: "shuffle",
    rarity: "uncommon",
    check: (ctx) => {
      const formats = new Set(ctx.matches.map((m) => m.format));
      return formats.size >= 3;
    },
    progress: (ctx) => ({ current: new Set(ctx.matches.map((m) => m.format)).size, target: 3 }),
  },
  {
    id: "globetrotter",
    name: "Globetrotter",
    description: "Play at 5+ different venues",
    category: "exploration",
    icon: "globe",
    rarity: "uncommon",
    group: "venues",
    tier: 1,
    check: (ctx) => {
      const venues = new Set(ctx.matches.map((m) => m.venue).filter(Boolean));
      return venues.size >= 5;
    },
    progress: (ctx) => ({ current: new Set(ctx.matches.map((m) => m.venue).filter(Boolean)).size, target: 5 }),
  },
  {
    id: "world_traveler",
    name: "World Traveler",
    description: "Play at 15+ different venues",
    category: "exploration",
    icon: "globe",
    rarity: "rare",
    group: "venues",
    tier: 2,
    check: (ctx) => {
      const venues = new Set(ctx.matches.map((m) => m.venue).filter(Boolean));
      return venues.size >= 15;
    },
    progress: (ctx) => ({ current: new Set(ctx.matches.map((m) => m.venue).filter(Boolean)).size, target: 15 }),
  },
  {
    id: "venue_master",
    name: "Venue Master",
    description: "Play at 25+ different venues",
    category: "exploration",
    icon: "globe",
    rarity: "epic",
    group: "venues",
    tier: 3,
    check: (ctx) => {
      const venues = new Set(ctx.matches.map((m) => m.venue).filter(Boolean));
      return venues.size >= 25;
    },
    progress: (ctx) => ({ current: new Set(ctx.matches.map((m) => m.venue).filter(Boolean)).size, target: 25 }),
  },
  {
    id: "venue_legend",
    name: "Venue Legend",
    description: "Play at 40+ different venues",
    category: "exploration",
    icon: "globe",
    rarity: "legendary",
    group: "venues",
    tier: 4,
    check: (ctx) => {
      const venues = new Set(ctx.matches.map((m) => m.venue).filter(Boolean));
      return venues.size >= 40;
    },
    progress: (ctx) => ({ current: new Set(ctx.matches.map((m) => m.venue).filter(Boolean)).size, target: 40 }),
  },

  // ══════════════════════════════════════════
  // FORMAT SPECIFIC (tiered)
  // ══════════════════════════════════════════
  {
    id: "blitz_10",
    name: "Blitz Runner",
    description: "Play 10 Blitz matches",
    category: "fun",
    icon: "bolt",
    rarity: "common",
    group: "blitz",
    tier: 1,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Blitz).length >= 10,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Blitz).length, target: 10 }),
  },
  {
    id: "blitz_100",
    name: "Blitz Blaster",
    description: "Play 100 Blitz matches",
    category: "fun",
    icon: "bolt",
    rarity: "rare",
    group: "blitz",
    tier: 2,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Blitz).length >= 100,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Blitz).length, target: 100 }),
  },
  {
    id: "blitz_250",
    name: "Blitz Master",
    description: "Play 250 Blitz matches",
    category: "fun",
    icon: "bolt",
    rarity: "epic",
    group: "blitz",
    tier: 3,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Blitz).length >= 250,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Blitz).length, target: 250 }),
  },
  {
    id: "blitz_500",
    name: "Blitz Legend",
    description: "Play 500 Blitz matches",
    category: "fun",
    icon: "bolt",
    rarity: "legendary",
    group: "blitz",
    tier: 4,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Blitz).length >= 500,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Blitz).length, target: 500 }),
  },
  {
    id: "cc_10",
    name: "CC Grinder",
    description: "Play 10 Classic Constructed matches",
    category: "fun",
    icon: "hammer",
    rarity: "common",
    group: "cc",
    tier: 1,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length >= 10,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length, target: 10 }),
  },
  {
    id: "cc_100",
    name: "Constructed Master",
    description: "Play 100 Classic Constructed matches",
    category: "fun",
    icon: "hammer",
    rarity: "rare",
    group: "cc",
    tier: 2,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length >= 100,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length, target: 100 }),
  },
  {
    id: "cc_250",
    name: "CC Master",
    description: "Play 250 Classic Constructed matches",
    category: "fun",
    icon: "hammer",
    rarity: "epic",
    group: "cc",
    tier: 3,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length >= 250,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length, target: 250 }),
  },
  {
    id: "cc_500",
    name: "CC Legend",
    description: "Play 500 Classic Constructed matches",
    category: "fun",
    icon: "hammer",
    rarity: "legendary",
    group: "cc",
    tier: 4,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length >= 500,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.ClassicConstructed).length, target: 500 }),
  },
  {
    id: "draft_5",
    name: "Drafter",
    description: "Play 5 Draft matches",
    category: "fun",
    icon: "cards",
    rarity: "common",
    group: "draft",
    tier: 1,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Draft).length >= 5,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Draft).length, target: 5 }),
  },
  {
    id: "draft_25",
    name: "Draft Expert",
    description: "Play 25 Draft matches",
    category: "fun",
    icon: "cards",
    rarity: "rare",
    group: "draft",
    tier: 2,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Draft).length >= 25,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Draft).length, target: 25 }),
  },
  {
    id: "draft_50",
    name: "Draft Master",
    description: "Play 50 Draft matches",
    category: "fun",
    icon: "cards",
    rarity: "epic",
    group: "draft",
    tier: 3,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Draft).length >= 50,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Draft).length, target: 50 }),
  },
  {
    id: "draft_100",
    name: "Draft Legend",
    description: "Play 100 Draft matches",
    category: "fun",
    icon: "cards",
    rarity: "legendary",
    group: "draft",
    tier: 4,
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Draft).length >= 100,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Draft).length, target: 100 }),
  },

  // ══════════════════════════════════════════
  // FUN / MISC (singles + small groups)
  // ══════════════════════════════════════════
  {
    id: "peacekeeper",
    name: "Peacekeeper",
    description: "Draw a match",
    category: "fun",
    icon: "handshake",
    rarity: "common",
    group: "draws",
    tier: 1,
    check: (ctx) => ctx.overall.totalDraws >= 1,
    progress: (ctx) => ({ current: ctx.overall.totalDraws, target: 1 }),
  },
  {
    id: "swiss_diplomat",
    name: "Swiss Diplomat",
    description: "Draw 5 matches",
    category: "fun",
    icon: "dove",
    rarity: "uncommon",
    group: "draws",
    tier: 2,
    check: (ctx) => ctx.overall.totalDraws >= 5,
    progress: (ctx) => ({ current: ctx.overall.totalDraws, target: 5 }),
  },
  {
    id: "swiss_army",
    name: "Swiss Army",
    description: "Draw 15 matches",
    category: "fun",
    icon: "dove",
    rarity: "rare",
    group: "draws",
    tier: 3,
    check: (ctx) => ctx.overall.totalDraws >= 15,
    progress: (ctx) => ({ current: ctx.overall.totalDraws, target: 15 }),
  },
  {
    id: "swiss_master",
    name: "Master Diplomat",
    description: "Draw 25 matches",
    category: "fun",
    icon: "dove",
    rarity: "epic",
    group: "draws",
    tier: 4,
    check: (ctx) => ctx.overall.totalDraws >= 25,
    progress: (ctx) => ({ current: ctx.overall.totalDraws, target: 25 }),
  },
  {
    id: "comeback_king",
    name: "Comeback Story",
    description: "Win 50%+ overall after 20+ matches",
    category: "fun",
    icon: "trending",
    rarity: "uncommon",
    check: (ctx) => ctx.matches.length >= 20 && ctx.overall.overallWinRate >= 50,
    progress: (ctx) => ({ current: ctx.matches.length, target: 20 }),
  },
  {
    id: "rival",
    name: "Rival",
    description: "Play the same opponent 5+ times",
    category: "fun",
    icon: "versus",
    rarity: "uncommon",
    group: "rival",
    tier: 1,
    check: (ctx) => ctx.opponentStats.some((o) => o.totalMatches >= 5 && o.opponentName !== "Unknown"),
    progress: (ctx) => ({ current: Math.max(0, ...ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").map((o) => o.totalMatches)), target: 5 }),
  },
  {
    id: "archrival",
    name: "Archrival",
    description: "Play the same opponent 15+ times",
    category: "fun",
    icon: "versus",
    rarity: "rare",
    group: "rival",
    tier: 2,
    check: (ctx) => ctx.opponentStats.some((o) => o.totalMatches >= 15 && o.opponentName !== "Unknown"),
    progress: (ctx) => ({ current: Math.max(0, ...ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").map((o) => o.totalMatches)), target: 15 }),
  },
  {
    id: "nemesis",
    name: "Nemesis",
    description: "Play the same opponent 25+ times",
    category: "fun",
    icon: "versus",
    rarity: "epic",
    group: "rival",
    tier: 3,
    check: (ctx) => ctx.opponentStats.some((o) => o.totalMatches >= 25 && o.opponentName !== "Unknown"),
    progress: (ctx) => ({ current: Math.max(0, ...ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").map((o) => o.totalMatches)), target: 25 }),
  },
  {
    id: "eternal_rival",
    name: "Eternal Rival",
    description: "Play the same opponent 50+ times",
    category: "fun",
    icon: "versus",
    rarity: "legendary",
    group: "rival",
    tier: 4,
    check: (ctx) => ctx.opponentStats.some((o) => o.totalMatches >= 50 && o.opponentName !== "Unknown"),
    progress: (ctx) => ({ current: Math.max(0, ...ctx.opponentStats.filter((o) => o.opponentName !== "Unknown").map((o) => o.totalMatches)), target: 50 }),
  },
  {
    id: "nemesis_slayer",
    name: "Nemesis Slayer",
    description: "Beat an opponent you've lost to 3+ times",
    category: "fun",
    icon: "sword",
    rarity: "rare",
    check: (ctx) => ctx.opponentStats.some(
      (o) => o.losses >= 3 && o.wins >= 1 && o.opponentName !== "Unknown"
    ),
  },
  {
    id: "rated_10",
    name: "Rated Warrior",
    description: "Play 10 rated matches",
    category: "fun",
    icon: "star-badge",
    rarity: "uncommon",
    group: "rated",
    tier: 1,
    check: (ctx) => ratedCount(ctx) >= 10,
    progress: (ctx) => ({ current: ratedCount(ctx), target: 10 }),
  },
  {
    id: "rated_50",
    name: "Rated Veteran",
    description: "Play 50 rated matches",
    category: "fun",
    icon: "star-badge",
    rarity: "rare",
    group: "rated",
    tier: 2,
    check: (ctx) => ratedCount(ctx) >= 50,
    progress: (ctx) => ({ current: ratedCount(ctx), target: 50 }),
  },
  {
    id: "rated_100",
    name: "Rated Master",
    description: "Play 100 rated matches",
    category: "fun",
    icon: "star-badge",
    rarity: "epic",
    group: "rated",
    tier: 3,
    check: (ctx) => ratedCount(ctx) >= 100,
    progress: (ctx) => ({ current: ratedCount(ctx), target: 100 }),
  },
  {
    id: "rated_250",
    name: "Rated Legend",
    description: "Play 250 rated matches",
    category: "fun",
    icon: "star-badge",
    rarity: "legendary",
    group: "rated",
    tier: 4,
    check: (ctx) => ratedCount(ctx) >= 250,
    progress: (ctx) => ({ current: ratedCount(ctx), target: 250 }),
  },
  {
    id: "win_rate_60",
    name: "Consistent",
    description: "Maintain 60%+ win rate over 50+ matches",
    category: "mastery",
    icon: "trending",
    rarity: "rare",
    check: (ctx) => ctx.matches.length >= 50 && ctx.overall.overallWinRate >= 60,
    progress: (ctx) => ({ current: ctx.matches.length >= 50 ? Math.round(ctx.overall.overallWinRate) : 0, target: 60 }),
  },
  {
    id: "win_rate_70",
    name: "Elite",
    description: "Maintain 70%+ win rate over 50+ matches",
    category: "mastery",
    icon: "crown",
    rarity: "epic",
    check: (ctx) => ctx.matches.length >= 50 && ctx.overall.overallWinRate >= 70,
    progress: (ctx) => ({ current: ctx.matches.length >= 50 ? Math.round(ctx.overall.overallWinRate) : 0, target: 70 }),
  },
  {
    id: "sealed_5",
    name: "Sealed Specialist",
    description: "Play 5 Sealed matches",
    category: "fun",
    icon: "cards",
    rarity: "uncommon",
    check: (ctx) => ctx.matches.filter((m) => m.format === GameFormat.Sealed).length >= 5,
    progress: (ctx) => ({ current: ctx.matches.filter((m) => m.format === GameFormat.Sealed).length, target: 5 }),
  },
  // ══════════════════════════════════════════
  // KUDOS (peer endorsements — tiered per type)
  // ══════════════════════════════════════════
  // Given
  {
    id: "kudos_given_1",
    name: "First Compliment",
    description: "Give your first kudos",
    category: "social",
    icon: "megaphone",
    rarity: "common",
    group: "kudos_given",
    tier: 1,
    check: (ctx) => kudosGivenTotal(ctx) >= 1,
    progress: (ctx) => ({ current: kudosGivenTotal(ctx), target: 1 }),
  },
  {
    id: "kudos_given_10",
    name: "Table Cheerleader",
    description: "Give 10 kudos",
    category: "social",
    icon: "megaphone",
    rarity: "uncommon",
    group: "kudos_given",
    tier: 2,
    check: (ctx) => kudosGivenTotal(ctx) >= 10,
    progress: (ctx) => ({ current: kudosGivenTotal(ctx), target: 10 }),
  },
  {
    id: "kudos_given_25",
    name: "Hype Builder",
    description: "Give 25 kudos",
    category: "social",
    icon: "megaphone",
    rarity: "rare",
    group: "kudos_given",
    tier: 3,
    check: (ctx) => kudosGivenTotal(ctx) >= 25,
    progress: (ctx) => ({ current: kudosGivenTotal(ctx), target: 25 }),
  },
  {
    id: "kudos_given_50",
    name: "Community Booster",
    description: "Give 50 kudos",
    category: "social",
    icon: "megaphone",
    rarity: "epic",
    group: "kudos_given",
    tier: 4,
    check: (ctx) => kudosGivenTotal(ctx) >= 50,
    progress: (ctx) => ({ current: kudosGivenTotal(ctx), target: 50 }),
  },
  {
    id: "kudos_given_100",
    name: "Praise Legend",
    description: "Give 100 kudos",
    category: "social",
    icon: "megaphone",
    rarity: "legendary",
    group: "kudos_given",
    tier: 5,
    check: (ctx) => kudosGivenTotal(ctx) >= 100,
    progress: (ctx) => ({ current: kudosGivenTotal(ctx), target: 100 }),
  },
  // Props
  {
    id: "kudos_props_1",
    name: "Acknowledged",
    description: "Receive props from 1 player",
    category: "social",
    icon: "thumbsUp",
    rarity: "common",
    group: "kudos_props",
    tier: 1,
    check: (ctx) => (ctx.kudosCounts?.props ?? 0) >= 1,
    progress: (ctx) => ({ current: ctx.kudosCounts?.props ?? 0, target: 1 }),
  },
  {
    id: "kudos_props_5",
    name: "Well Liked",
    description: "Receive props from 5 players",
    category: "social",
    icon: "thumbsUp",
    rarity: "uncommon",
    group: "kudos_props",
    tier: 2,
    check: (ctx) => (ctx.kudosCounts?.props ?? 0) >= 5,
    progress: (ctx) => ({ current: ctx.kudosCounts?.props ?? 0, target: 5 }),
  },
  {
    id: "kudos_props_15",
    name: "Fan Favorite",
    description: "Receive props from 15 players",
    category: "social",
    icon: "thumbsUp",
    rarity: "rare",
    group: "kudos_props",
    tier: 3,
    check: (ctx) => (ctx.kudosCounts?.props ?? 0) >= 15,
    progress: (ctx) => ({ current: ctx.kudosCounts?.props ?? 0, target: 15 }),
  },
  {
    id: "kudos_props_30",
    name: "Community Star",
    description: "Receive props from 30 players",
    category: "social",
    icon: "thumbsUp",
    rarity: "epic",
    group: "kudos_props",
    tier: 4,
    check: (ctx) => (ctx.kudosCounts?.props ?? 0) >= 30,
    progress: (ctx) => ({ current: ctx.kudosCounts?.props ?? 0, target: 30 }),
  },
  {
    id: "kudos_props_50",
    name: "Beloved",
    description: "Receive props from 50 players",
    category: "social",
    icon: "thumbsUp",
    rarity: "legendary",
    group: "kudos_props",
    tier: 5,
    check: (ctx) => (ctx.kudosCounts?.props ?? 0) >= 50,
    progress: (ctx) => ({ current: ctx.kudosCounts?.props ?? 0, target: 50 }),
  },
  // Good Sport
  {
    id: "kudos_good_sport_1",
    name: "Good Sport",
    description: "Recognized as a good sport by 1 player",
    category: "social",
    icon: "handshake",
    rarity: "common",
    group: "kudos_good_sport",
    tier: 1,
    check: (ctx) => (ctx.kudosCounts?.good_sport ?? 0) >= 1,
    progress: (ctx) => ({ current: ctx.kudosCounts?.good_sport ?? 0, target: 1 }),
  },
  {
    id: "kudos_good_sport_5",
    name: "Sportsman",
    description: "Recognized as a good sport by 5 players",
    category: "social",
    icon: "handshake",
    rarity: "uncommon",
    group: "kudos_good_sport",
    tier: 2,
    check: (ctx) => (ctx.kudosCounts?.good_sport ?? 0) >= 5,
    progress: (ctx) => ({ current: ctx.kudosCounts?.good_sport ?? 0, target: 5 }),
  },
  {
    id: "kudos_good_sport_15",
    name: "Gracious",
    description: "Recognized as a good sport by 15 players",
    category: "social",
    icon: "handshake",
    rarity: "rare",
    group: "kudos_good_sport",
    tier: 3,
    check: (ctx) => (ctx.kudosCounts?.good_sport ?? 0) >= 15,
    progress: (ctx) => ({ current: ctx.kudosCounts?.good_sport ?? 0, target: 15 }),
  },
  {
    id: "kudos_good_sport_30",
    name: "True Sportsman",
    description: "Recognized as a good sport by 30 players",
    category: "social",
    icon: "handshake",
    rarity: "epic",
    group: "kudos_good_sport",
    tier: 4,
    check: (ctx) => (ctx.kudosCounts?.good_sport ?? 0) >= 30,
    progress: (ctx) => ({ current: ctx.kudosCounts?.good_sport ?? 0, target: 30 }),
  },
  {
    id: "kudos_good_sport_50",
    name: "Zen Master",
    description: "Recognized as a good sport by 50 players",
    category: "social",
    icon: "handshake",
    rarity: "legendary",
    group: "kudos_good_sport",
    tier: 5,
    check: (ctx) => (ctx.kudosCounts?.good_sport ?? 0) >= 50,
    progress: (ctx) => ({ current: ctx.kudosCounts?.good_sport ?? 0, target: 50 }),
  },
  // Skilled
  {
    id: "kudos_skilled_1",
    name: "Noticed",
    description: "Recognized as skilled by 1 player",
    category: "social",
    icon: "bolt",
    rarity: "common",
    group: "kudos_skilled",
    tier: 1,
    check: (ctx) => (ctx.kudosCounts?.skilled ?? 0) >= 1,
    progress: (ctx) => ({ current: ctx.kudosCounts?.skilled ?? 0, target: 1 }),
  },
  {
    id: "kudos_skilled_5",
    name: "Respected",
    description: "Recognized as skilled by 5 players",
    category: "social",
    icon: "bolt",
    rarity: "uncommon",
    group: "kudos_skilled",
    tier: 2,
    check: (ctx) => (ctx.kudosCounts?.skilled ?? 0) >= 5,
    progress: (ctx) => ({ current: ctx.kudosCounts?.skilled ?? 0, target: 5 }),
  },
  {
    id: "kudos_skilled_15",
    name: "Feared",
    description: "Recognized as skilled by 15 players",
    category: "social",
    icon: "bolt",
    rarity: "rare",
    group: "kudos_skilled",
    tier: 3,
    check: (ctx) => (ctx.kudosCounts?.skilled ?? 0) >= 15,
    progress: (ctx) => ({ current: ctx.kudosCounts?.skilled ?? 0, target: 15 }),
  },
  {
    id: "kudos_skilled_30",
    name: "Prodigy",
    description: "Recognized as skilled by 30 players",
    category: "social",
    icon: "bolt",
    rarity: "epic",
    group: "kudos_skilled",
    tier: 4,
    check: (ctx) => (ctx.kudosCounts?.skilled ?? 0) >= 30,
    progress: (ctx) => ({ current: ctx.kudosCounts?.skilled ?? 0, target: 30 }),
  },
  {
    id: "kudos_skilled_50",
    name: "Grandmaster",
    description: "Recognized as skilled by 50 players",
    category: "social",
    icon: "bolt",
    rarity: "legendary",
    group: "kudos_skilled",
    tier: 5,
    check: (ctx) => (ctx.kudosCounts?.skilled ?? 0) >= 50,
    progress: (ctx) => ({ current: ctx.kudosCounts?.skilled ?? 0, target: 50 }),
  },
  // Helpful
  {
    id: "kudos_helpful_1",
    name: "Helping Hand",
    description: "Recognized as helpful by 1 player",
    category: "social",
    icon: "sparkles",
    rarity: "common",
    group: "kudos_helpful",
    tier: 1,
    check: (ctx) => (ctx.kudosCounts?.helpful ?? 0) >= 1,
    progress: (ctx) => ({ current: ctx.kudosCounts?.helpful ?? 0, target: 1 }),
  },
  {
    id: "kudos_helpful_5",
    name: "Guide",
    description: "Recognized as helpful by 5 players",
    category: "social",
    icon: "sparkles",
    rarity: "uncommon",
    group: "kudos_helpful",
    tier: 2,
    check: (ctx) => (ctx.kudosCounts?.helpful ?? 0) >= 5,
    progress: (ctx) => ({ current: ctx.kudosCounts?.helpful ?? 0, target: 5 }),
  },
  {
    id: "kudos_helpful_15",
    name: "Mentor",
    description: "Recognized as helpful by 15 players",
    category: "social",
    icon: "sparkles",
    rarity: "rare",
    group: "kudos_helpful",
    tier: 3,
    check: (ctx) => (ctx.kudosCounts?.helpful ?? 0) >= 15,
    progress: (ctx) => ({ current: ctx.kudosCounts?.helpful ?? 0, target: 15 }),
  },
  {
    id: "kudos_helpful_30",
    name: "Pillar of the Community",
    description: "Recognized as helpful by 30 players",
    category: "social",
    icon: "sparkles",
    rarity: "epic",
    group: "kudos_helpful",
    tier: 4,
    check: (ctx) => (ctx.kudosCounts?.helpful ?? 0) >= 30,
    progress: (ctx) => ({ current: ctx.kudosCounts?.helpful ?? 0, target: 30 }),
  },
  {
    id: "kudos_helpful_50",
    name: "Sage",
    description: "Recognized as helpful by 50 players",
    category: "social",
    icon: "sparkles",
    rarity: "legendary",
    group: "kudos_helpful",
    tier: 5,
    check: (ctx) => (ctx.kudosCounts?.helpful ?? 0) >= 50,
    progress: (ctx) => ({ current: ctx.kudosCounts?.helpful ?? 0, target: 50 }),
  },

  // ── Category: Puzzle games (FaBdoku, Card FaBdoku, Crossword, Connections) ──
  ...tieredGameAchievements("puzzle", "Puzzle", "puzzle game", "grid", "puzzle_games", puzzleCount),
  ...tieredGameAchievements("fabdoku", "FaBdoku", "FaBdoku puzzle", "grid", "fabdoku_games", fabdokuCount),
  ...tieredGameAchievements("fabdoku_card", "Card FaBdoku", "Card FaBdoku puzzle", "cards", "fabdoku_card_games", fabdokuCardCount),
  ...tieredGameAchievements("crossword", "Crossword", "crossword", "book", "crossword_games", crosswordCount),
  ...tieredGameAchievements("connections", "Connections", "Connections board", "shuffle", "connections_games", connectionsCount),

  // ── Category: Knowledge games (Hero Guesser, Matchup Mania, Trivia, Timeline) ──
  ...tieredGameAchievements("knowledge", "Knowledge", "knowledge game", "brain", "knowledge_games", knowledgeCount),
  ...tieredGameAchievements("hero_guesser", "Hero Guesser", "Hero Guesser run", "people", "hero_guesser_games", heroGuesserCount),
  ...tieredGameAchievements("matchup_mania", "Matchup Mania", "Matchup Mania run", "versus", "matchup_mania_games", matchupManiaCount),
  ...tieredGameAchievements("trivia", "Trivia", "trivia round", "lightbulb", "trivia_games", triviaCount),
  ...tieredGameAchievements("timeline", "Timeline", "Timeline run", "scroll", "timeline_games", timelineCount),

  // ── Dice + Ninja games ──
  ...tieredGameAchievements("rampage", "Rampage", "Rhinar's Rampage game", "hammer", "rampage_games", (ctx) => ctx.rampageStats?.gamesPlayed ?? 0),
  ...tieredGameAchievements("knockout", "Knockout", "Kayo's Knockout game", "bolt", "knockout_games", (ctx) => ctx.knockoutStats?.gamesPlayed ?? 0),
  ...tieredGameAchievements("brutebrawl", "Brute Brawl", "Brute Brawl game", "swords", "brutebrawl_games", (ctx) => ctx.brawlStats?.gamesPlayed ?? 0),
  ...tieredGameAchievements("ninjacombo", "Katsu's Combo", "Katsu's Combo game", "target", "ninjacombo_games", (ctx) => ctx.ninjaComboStats?.gamesPlayed ?? 0),
  ...tieredGameAchievements("shadowstrike", "Shadow Strike", "Shadow Strike game", "masks", "shadowstrike_games", (ctx) => ctx.shadowStrikeStats?.gamesPlayed ?? 0),
  ...tieredGameAchievements("bladedash", "Blade Dash", "Blade Dash game", "wave", "bladedash_games", (ctx) => ctx.bladeDashStats?.gamesPlayed ?? 0),

  // ── Game skill / accumulator one-offs ──
  {
    id: "rampage_damage_1000",
    name: "Rampage Rager",
    description: "Deal 1,000 total damage in Rhinar's Rampage",
    category: "games",
    icon: "hammer",
    rarity: "rare",
    check: (ctx) => (ctx.rampageStats?.totalDamageDealt ?? 0) >= 1000,
    progress: (ctx) => ({ current: ctx.rampageStats?.totalDamageDealt ?? 0, target: 1000 }),
  },
  {
    id: "knockout_damage_1000",
    name: "Heavy Hitter",
    description: "Deal 1,000 total damage in Kayo's Knockout",
    category: "games",
    icon: "bolt",
    rarity: "rare",
    check: (ctx) => (ctx.knockoutStats?.totalDamageDealt ?? 0) >= 1000,
    progress: (ctx) => ({ current: ctx.knockoutStats?.totalDamageDealt ?? 0, target: 1000 }),
  },
  {
    id: "brawl_damage_1000",
    name: "Brawl Bruiser",
    description: "Deal 1,000 total damage in Brute Brawl",
    category: "games",
    icon: "swords",
    rarity: "rare",
    check: (ctx) => (ctx.brawlStats?.totalDamageDealt ?? 0) >= 1000,
    progress: (ctx) => ({ current: ctx.brawlStats?.totalDamageDealt ?? 0, target: 1000 }),
  },
  {
    id: "combo_perfect",
    name: "Flawless Chain",
    description: "Find the optimal chain in Katsu's Combo",
    category: "games",
    icon: "star",
    rarity: "rare",
    check: (ctx) => (ctx.ninjaComboStats?.perfectGames ?? 0) >= 1,
  },
  {
    id: "bladedash_perfect",
    name: "No Hints Needed",
    description: "Finish Blade Dash without using a hint",
    category: "games",
    icon: "check",
    rarity: "uncommon",
    check: (ctx) => (ctx.bladeDashStats?.perfectGames ?? 0) >= 1,
  },
  {
    id: "ss_pairs_100",
    name: "Pair Hunter",
    description: "Find 100 total pairs in Shadow Strike",
    category: "games",
    icon: "masks",
    rarity: "rare",
    check: (ctx) => (ctx.shadowStrikeStats?.totalPairsFound ?? 0) >= 100,
    progress: (ctx) => ({ current: ctx.shadowStrikeStats?.totalPairsFound ?? 0, target: 100 }),
  },

  // ── Daily-game day streak (any game counts; server-tracked play dates) ──
  {
    id: "gamestreak_3",
    name: "Warming Up",
    description: "Play a daily game 3 days in a row",
    category: "games",
    icon: "flame",
    rarity: "common",
    group: "game_streak",
    tier: 1,
    check: (ctx) => (ctx.gameDayStreak ?? 0) >= 3,
    progress: (ctx) => ({ current: ctx.gameDayStreak ?? 0, target: 3 }),
  },
  {
    id: "gamestreak_7",
    name: "Weekly Ritual",
    description: "Play a daily game 7 days in a row",
    category: "games",
    icon: "flame",
    rarity: "uncommon",
    group: "game_streak",
    tier: 2,
    check: (ctx) => (ctx.gameDayStreak ?? 0) >= 7,
    progress: (ctx) => ({ current: ctx.gameDayStreak ?? 0, target: 7 }),
  },
  {
    id: "gamestreak_30",
    name: "Daily Devotion",
    description: "Play a daily game 30 days in a row",
    category: "games",
    icon: "flame",
    rarity: "epic",
    group: "game_streak",
    tier: 3,
    check: (ctx) => (ctx.gameDayStreak ?? 0) >= 30,
    progress: (ctx) => ({ current: ctx.gameDayStreak ?? 0, target: 30 }),
  },
  {
    id: "gamestreak_100",
    name: "Century of Play",
    description: "Play a daily game 100 days in a row",
    category: "games",
    icon: "flame",
    rarity: "legendary",
    group: "game_streak",
    tier: 4,
    check: (ctx) => (ctx.gameDayStreak ?? 0) >= 100,
    progress: (ctx) => ({ current: ctx.gameDayStreak ?? 0, target: 100 }),
  },
];

const TOTAL_TIERS: [number, Achievement["rarity"], string][] = [
  [10, "common", "Collector I"],
  [25, "uncommon", "Collector II"],
  [50, "rare", "Collector III"],
  [75, "rare", "Collector IV"],
  [100, "epic", "Collector V"],
  [125, "legendary", "Collector VI"],
];

/** Number of core achievements earned — computed once per context instead of
 *  once per Collector tier per check AND per progress (12× all 180 checks). */
function coreEarnedCount(ctx: CheckContext): number {
  const d = derived(ctx);
  if (d.coreEarned === undefined) d.coreEarned = CORE_ACHIEVEMENTS.filter((a) => a.check(ctx)).length;
  return d.coreEarned;
}

const META_ACHIEVEMENTS: AchievementDef[] = TOTAL_TIERS.map(([threshold, rarity, name], i) => ({
  id: `total_achievements_${threshold}`,
  name,
  description: `Earn ${threshold} achievements`,
  category: "mastery" as const,
  icon: "trophy",
  rarity,
  group: "total_achievements",
  tier: i + 1,
  check: (ctx: CheckContext) => coreEarnedCount(ctx) >= threshold,
  progress: (ctx: CheckContext) => ({ current: coreEarnedCount(ctx), target: threshold }),
}));

const ACHIEVEMENTS: AchievementDef[] = [...CORE_ACHIEVEMENTS, ...META_ACHIEVEMENTS];

/** Evaluate which achievements a player has earned */
export function evaluateAchievements(
  matches: MatchRecord[],
  overall: OverallStats,
  heroStats: HeroStats[],
  opponentStats: OpponentStats[],
  kudosCounts?: Record<string, number>,
  fabdokuStats?: FaBdokuStats,
  heroGuesserStats?: HeroGuesserStats,
  matchupManiaStats?: MatchupManiaStats,
  triviaStats?: TriviaStats,
  timelineStats?: TimelineStats,
  connectionsStats?: ConnectionsStats,
  fabdokuCardStats?: FaBdokuStats,
  crosswordStats?: CrosswordStats,
  kudosGivenCounts?: Record<string, number>,
  extra?: ExtraGameStats,
): Achievement[] {
  const ctx: CheckContext = { matches, overall, heroStats, opponentStats, kudosCounts, kudosGivenCounts, fabdokuStats, fabdokuCardStats, crosswordStats, heroGuesserStats, matchupManiaStats, triviaStats, timelineStats, connectionsStats, ...extra };
  return ACHIEVEMENTS.filter((a) => a.check(ctx)).map(({ check: _, progress: _p, ...rest }) => rest);
}

/** Get all possible achievements (for progress display) */
export function getAllAchievements(): Achievement[] {
  return ACHIEVEMENTS.map(({ check: _, progress: _p, ...rest }) => rest);
}

/** Compute progress for all achievements */
export function getAchievementProgress(
  matches: MatchRecord[],
  overall: OverallStats,
  heroStats: HeroStats[],
  opponentStats: OpponentStats[],
  kudosCounts?: Record<string, number>,
  fabdokuStats?: FaBdokuStats,
  heroGuesserStats?: HeroGuesserStats,
  matchupManiaStats?: MatchupManiaStats,
  triviaStats?: TriviaStats,
  timelineStats?: TimelineStats,
  connectionsStats?: ConnectionsStats,
  fabdokuCardStats?: FaBdokuStats,
  crosswordStats?: CrosswordStats,
  kudosGivenCounts?: Record<string, number>,
  extra?: ExtraGameStats,
): Record<string, { current: number; target: number }> {
  const ctx: CheckContext = { matches, overall, heroStats, opponentStats, kudosCounts, kudosGivenCounts, fabdokuStats, fabdokuCardStats, crosswordStats, heroGuesserStats, matchupManiaStats, triviaStats, timelineStats, connectionsStats, ...extra };
  const result: Record<string, { current: number; target: number }> = {};
  for (const a of ACHIEVEMENTS) {
    if (a.progress) {
      result[a.id] = a.progress(ctx);
    }
  }
  return result;
}

/** Rarity colors for styling */
export const rarityColors: Record<Achievement["rarity"], { text: string; bg: string; border: string }> = {
  common: { text: "text-amber-200", bg: "bg-amber-200/10", border: "border-amber-200/30" },
  uncommon: { text: "text-green-400", bg: "bg-green-400/10", border: "border-green-400/30" },
  rare: { text: "text-blue-400", bg: "bg-blue-400/10", border: "border-blue-400/30" },
  epic: { text: "text-purple-400", bg: "bg-purple-400/10", border: "border-purple-400/30" },
  legendary: { text: "text-fab-gold", bg: "bg-fab-gold/10", border: "border-fab-gold/30" },
};
