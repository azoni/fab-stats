import type { MatchRecord, HeroMastery } from "@/types";
import { MatchResult } from "@/types";
import { byTimePlayed, computeHeroStats, computeOverallStats, computeStreaks } from "./stats";
import { computeHeroMastery } from "./mastery";
import { splitNotes } from "./match-notes";

export interface SessionRecap {
  /** Matches imported this session */
  sessionMatches: MatchRecord[];
  /** Session record */
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  /** Best streak within the session */
  bestStreak: number;
  /** Hero insights: win rate changes, tier ups */
  heroInsights: HeroInsight[];
  /** Opponents faced this session never seen before the import */
  newOpponents: NewOpponent[];
  /** Your hero-vs-hero record from this session (known heroes only) */
  sessionMatchups: SessionMatchup[];
  /** Session matches missing an opponent hero — drives the "fill to unlock" nudge */
  missingOpponentHeroCount: number;
  /** Distinct events imported this session (drives full-vs-compact recap) */
  eventCount: number;
  /** Distinct day-2 events in this import — celebrated in the recap */
  day2EventCount: number;
  /** Names of the day-2 events (for the recap "you made Day 2 at X" line) */
  day2EventNames: string[];
  /** Overall stats after import */
  newOverallWinRate: number;
  newTotalMatches: number;
  /** Streak info after import */
  currentStreak: { type: "win" | "loss"; count: number } | null;
}

export interface NewOpponent {
  name: string;
  hero?: string;
}

export interface SessionMatchup {
  heroPlayed: string;
  opponentHero: string;
  wins: number;
  losses: number;
  draws: number;
}

export interface HeroInsight {
  heroName: string;
  sessionMatches: number;
  sessionWins: number;
  sessionLosses: number;
  sessionDraws: number;
  /** null if hero is new */
  previousWinRate: number | null;
  newWinRate: number;
  newTotalMatches: number;
  /** Mastery tier change */
  previousTier: HeroMastery | null;
  newTier: HeroMastery;
  tierUp: boolean;
}

export function computeSessionRecap(
  beforeMatches: MatchRecord[],
  afterMatches: MatchRecord[],
  sessionMatches: MatchRecord[]
): SessionRecap {
  const wins = sessionMatches.filter((m) => m.result === MatchResult.Win).length;
  const losses = sessionMatches.filter((m) => m.result === MatchResult.Loss).length;
  const draws = sessionMatches.filter((m) => m.result === MatchResult.Draw).length;
  const total = wins + losses + draws;
  const winRate = total > 0 ? (wins / total) * 100 : 0;

  // Best win streak within session
  const bestStreak = computeStreaks([...sessionMatches].sort(byTimePlayed)).longestWinStreak;

  // Hero insights
  const beforeHeroStats = computeHeroStats(beforeMatches);
  const afterHeroStats = computeHeroStats(afterMatches);
  const beforeMastery = computeHeroMastery(beforeHeroStats);
  const afterMastery = computeHeroMastery(afterHeroStats);

  // Heroes played in session
  const sessionHeroes = new Set(
    sessionMatches
      .map((m) => m.heroPlayed)
      .filter((h) => h && h !== "Unknown")
  );

  const heroInsights: HeroInsight[] = [];
  for (const heroName of sessionHeroes) {
    const count = (result: MatchResult) => sessionMatches.filter((m) => m.heroPlayed === heroName && m.result === result).length;
    const [sWins, sLosses, sDraws] = [MatchResult.Win, MatchResult.Loss, MatchResult.Draw].map(count);

    const beforeHero = beforeHeroStats.find((h) => h.heroName === heroName);
    const afterHero = afterHeroStats.find((h) => h.heroName === heroName);
    const beforeTier = beforeMastery.find((m) => m.heroName === heroName) ?? null;
    const afterTier = afterMastery.find((m) => m.heroName === heroName);

    if (!afterHero || !afterTier) continue;

    heroInsights.push({
      heroName,
      sessionMatches: sWins + sLosses + sDraws,
      sessionWins: sWins,
      sessionLosses: sLosses,
      sessionDraws: sDraws,
      previousWinRate: beforeHero ? beforeHero.winRate : null,
      newWinRate: afterHero.winRate,
      newTotalMatches: afterHero.totalMatches,
      previousTier: beforeTier,
      newTier: afterTier,
      tierUp: beforeTier ? afterTier.tier !== beforeTier.tier : false,
    });
  }

  // Sort: tier ups first, then by session matches
  heroInsights.sort((a, b) => {
    if (a.tierUp !== b.tierUp) return a.tierUp ? -1 : 1;
    return b.sessionMatches - a.sessionMatches;
  });

  // New opponents — opponents in the session never seen before this import, neither
  // under this name nor (players rename themselves) under this GEM ID.
  const opponentKeys = (m: MatchRecord) => [(m.opponentName || "").trim().toLowerCase(), m.opponentGemId].filter(Boolean) as string[];
  const seenOpponents = new Set(beforeMatches.flatMap(opponentKeys));
  const newOpponents: NewOpponent[] = [];
  for (const m of sessionMatches) {
    const name = (m.opponentName || "").trim();
    if (!name || name === "Unknown" || m.result === MatchResult.Bye) continue;
    const keys = opponentKeys(m);
    if (!keys.some((key) => seenOpponents.has(key))) {
      newOpponents.push({ name, hero: m.opponentHero && m.opponentHero !== "Unknown" ? m.opponentHero : undefined });
    }
    for (const key of keys) seenOpponents.add(key);
  }

  // Session hero-vs-hero matchups (both heroes known).
  const matchupMap = new Map<string, SessionMatchup>();
  for (const m of sessionMatches) {
    if (!m.heroPlayed || m.heroPlayed === "Unknown") continue;
    if (!m.opponentHero || m.opponentHero === "Unknown") continue;
    const key = `${m.heroPlayed}|${m.opponentHero}`;
    const cur = matchupMap.get(key) ?? { heroPlayed: m.heroPlayed, opponentHero: m.opponentHero, wins: 0, losses: 0, draws: 0 };
    if (m.result === MatchResult.Win) cur.wins++;
    else if (m.result === MatchResult.Loss) cur.losses++;
    else if (m.result === MatchResult.Draw) cur.draws++;
    matchupMap.set(key, cur);
  }
  const sessionMatchups = [...matchupMap.values()].sort(
    (a, b) => (b.wins + b.losses + b.draws) - (a.wins + a.losses + a.draws),
  );

  // Matches missing an opponent hero (non-bye) — the data-driving nudge.
  const missingOpponentHeroCount = sessionMatches.filter(
    (m) => m.result !== MatchResult.Bye && (!m.opponentHero || m.opponentHero === "Unknown"),
  ).length;

  // Distinct events imported (eventName|date), drives full-vs-compact recap.
  const eventKey = (m: MatchRecord) => {
    const eventName = splitNotes(m.notes).event || `${m.date}-${m.format}`;
    return `${eventName}|${m.date}`;
  };
  const eventCount = new Set(sessionMatches.map(eventKey)).size;
  // Distinct day-2 events imported — a brag-worthy result worth celebrating.
  // Track names (not just a count) so the recap can say which event it was.
  const eventNameOf = (m: MatchRecord) => splitNotes(m.notes).event || `${m.date} ${m.format}`;
  const day2NameByKey = new Map<string, string>();
  for (const m of sessionMatches) {
    if (!m.day2) continue;
    day2NameByKey.set(eventKey(m), eventNameOf(m));
  }
  const day2EventNames = [...day2NameByKey.values()];
  const day2EventCount = day2NameByKey.size;

  // Overall stats after
  const afterOverall = computeOverallStats(afterMatches);
  const afterStreaks = computeStreaks([...afterMatches].sort(byTimePlayed));

  return {
    sessionMatches,
    wins,
    losses,
    draws,
    winRate,
    bestStreak,
    heroInsights,
    newOpponents,
    sessionMatchups,
    missingOpponentHeroCount,
    eventCount,
    day2EventCount,
    day2EventNames,
    newOverallWinRate: afterOverall.overallWinRate,
    newTotalMatches: afterOverall.totalMatches,
    currentStreak: afterStreaks.currentStreak
      ? { type: afterStreaks.currentStreak.type === MatchResult.Win ? "win" : "loss", count: afterStreaks.currentStreak.count }
      : null,
  };
}
