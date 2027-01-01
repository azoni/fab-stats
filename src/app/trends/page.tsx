"use client";
import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useMatches } from "@/hooks/useMatches";
import { MatchesTrouble } from "@/components/ui/MatchesTrouble";
import { useAuth } from "@/contexts/AuthContext";
import { useTeamOnce } from "@/hooks/useTeam";
import {
  inOrderPlayed,
  computeTrends,
  computeRollingWinRate,
  computeHeroStats,
  computeEventStats,
  computeEventTypeStats,
  computeVenueStats,
  computeStreaks,
  computePlayoffFinishes,
  getEventType,
  isRatedMatch,
} from "@/lib/stats";
import { MatchResult } from "@/types";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { countOpponents } from "@/lib/opponent-groups";
import { localDate } from "@/lib/constants";
import { computeEloHistory, getEloTier } from "@/lib/elo";
import { TrendsIcon } from "@/components/icons/NavIcons";
import { TrendsShareModal } from "@/components/trends/TrendsShareCard";
import { HomeTabs } from "@/components/home/HomeTabs";

const COLORS = {
  gold: "#c9a84c",
  win: "#22c55e",
  loss: "#ef4444",
  draw: "#eab308",
  muted: "#888899",
  border: "#2a2a3e",
  surface: "#141420",
  text: "#e5e5e5",
};

const FORMAT_COLORS = [
  "#c9a84c",
  "#8b1a1a",
  "#22c55e",
  "#6366f1",
  "#eab308",
  "#ec4899",
  "#14b8a6",
];

const EVENT_TYPE_COLORS: Record<string, string> = {
  Armory: "#22c55e",
  Skirmish: "#6366f1",
  ProQuest: "#c9a84c",
  "Road to Nationals": "#f59e0b",
  Battlegrounds: "#34d399",
  "Battle Hardened": "#ef4444",
  "The Calling": "#ec4899",
  Nationals: "#8b5cf6",
  "Pro Tour": "#14b8a6",
  Worlds: "#f97316",
  "Pre-Release": "#64748b",
  "On Demand": "#64748b",
  Other: "#888899",
};

const FINISH_COLORS: Record<string, string> = {
  champion: "#c9a84c",
  finalist: "#94a3b8",
  top4: "#d97706",
  top8: "#3b82f6",
};

const FINISH_LABELS: Record<string, string> = {
  champion: "Champion",
  finalist: "Finalist",
  top4: "Top 4",
  top8: "Top 8",
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const tooltipStyle = {
  backgroundColor: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 8,
  color: COLORS.text,
};

export default function TrendsPage() {
  const { matches, isLoaded, error: matchesError, refreshMatches } = useMatches();
  const { user, profile } = useAuth();
  const { team: myTeam } = useTeamOnce(profile?.teamId || null);
  const [granularity, setGranularity] = useState<"weekly" | "monthly">("weekly");
  const [windowSize, setWindowSize] = useState(10);
  const [showShare, setShowShare] = useState(false);

  // Filter state
  const [filterFormat, setFilterFormat] = useState("all");
  const [filterEventType, setFilterEventType] = useState("all");
  const [filterHero, setFilterHero] = useState("all");
  const [filterTimeRange, setFilterTimeRange] = useState("all");

  // Collapsible section state
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Cross-filtered options: each filter's options derived from matches filtered by OTHER active filters
  const allFormats = useMemo(() => {
    let pool = matches;
    if (filterEventType !== "all") pool = pool.filter((m) => getEventType(m) === filterEventType);
    if (filterHero !== "all") pool = pool.filter((m) => m.heroPlayed === filterHero);
    return [...new Set(pool.map((m) => m.format))].filter(Boolean).sort();
  }, [matches, filterEventType, filterHero]);

  const allEventTypes = useMemo(() => {
    let pool = matches;
    if (filterFormat !== "all") pool = pool.filter((m) => m.format === filterFormat);
    if (filterHero !== "all") pool = pool.filter((m) => m.heroPlayed === filterHero);
    return [...new Set(pool.map((m) => getEventType(m)))].filter((t) => t !== "Other").sort();
  }, [matches, filterFormat, filterHero]);

  const allHeroes = useMemo(() => {
    let pool = matches;
    if (filterFormat !== "all") pool = pool.filter((m) => m.format === filterFormat);
    if (filterEventType !== "all") pool = pool.filter((m) => getEventType(m) === filterEventType);
    return [...new Set(pool.map((m) => m.heroPlayed))].filter((h) => h && h !== "Unknown").sort();
  }, [matches, filterFormat, filterEventType]);

  // Auto-reset filters whose value is no longer available
  useEffect(() => {
    if (filterFormat !== "all" && !(allFormats as string[]).includes(filterFormat)) setFilterFormat("all");
    if (filterEventType !== "all" && !allEventTypes.includes(filterEventType)) setFilterEventType("all");
    if (filterHero !== "all" && !allHeroes.includes(filterHero)) setFilterHero("all");
  }, [allFormats, allEventTypes, allHeroes, filterFormat, filterEventType, filterHero]);

  // Filtered matches
  const filteredMatches = useMemo(() => {
    let fm = matches;
    if (filterFormat !== "all") {
      fm = fm.filter((m) => m.format === filterFormat);
    }
    if (filterEventType !== "all") {
      fm = fm.filter((m) => getEventType(m) === filterEventType);
    }
    if (filterHero !== "all") {
      fm = fm.filter((m) => m.heroPlayed === filterHero);
    }
    if (filterTimeRange !== "all") {
      const now = new Date();
      let cutoff: Date;
      if (filterTimeRange === "30d") cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      else if (filterTimeRange === "3m") cutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      else cutoff = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000); // 6m
      fm = fm.filter((m) => new Date(m.date) >= cutoff);
    }
    return fm.filter((m) => m.result !== MatchResult.Bye);
  }, [matches, filterFormat, filterEventType, filterHero, filterTimeRange]);

  const isFiltered = filterFormat !== "all" || filterEventType !== "all" || filterHero !== "all" || filterTimeRange !== "all";

  // Win Rate by Format
  const formatWinRate = useMemo(() => {
    const map = new Map<string, { w: number; l: number; d: number }>();
    for (const m of filteredMatches) {
      const f = m.format;
      const entry = map.get(f) ?? { w: 0, l: 0, d: 0 };
      if (m.result === MatchResult.Win) entry.w++;
      else if (m.result === MatchResult.Loss) entry.l++;
      else entry.d++;
      map.set(f, entry);
    }
    return Array.from(map.entries())
      .map(([format, { w, l, d }]) => {
        const total = w + l + d;
        return { format, wins: w, losses: l, draws: d, total, winRate: total > 0 ? Math.round((w / total) * 100) : 0 };
      })
      .filter((f) => f.total >= 2)
      .sort((a, b) => b.total - a.total);
  }, [filteredMatches]);

  // Win Rate by Day of Week
  const dayOfWeekData = useMemo(() => {
    const days = DAYS.map(() => ({ w: 0, l: 0, d: 0 }));
    for (const m of filteredMatches) {
      const day = localDate(m.date).getDay();
      if (m.result === MatchResult.Win) days[day].w++;
      else if (m.result === MatchResult.Loss) days[day].l++;
      else days[day].d++;
    }
    return DAYS.map((name, i) => {
      const { w, l, d } = days[i];
      const total = w + l + d;
      return { day: name, wins: w, losses: l, total, winRate: total > 0 ? Math.round((w / total) * 100) : 0 };
    }).filter((d) => d.total > 0);
  }, [filteredMatches]);

  // "Best Day" needs a minimum sample or a single lucky 100% day becomes the
  // headline over a weekday with 200 matches at 55% (same min-N guard used for
  // heroStats/venues elsewhere).
  const bestDay = useMemo(() => {
    const eligible = dayOfWeekData.filter((d) => d.total >= 5);
    if (eligible.length === 0) return null;
    return eligible.reduce((best, d) => (d.winRate > best.winRate ? d : best));
  }, [dayOfWeekData]);

  // Win Rate by Event Type
  const eventTypeWinRate = useMemo(() => {
    const map = new Map<string, { w: number; l: number; d: number }>();
    for (const m of filteredMatches) {
      const et = getEventType(m);
      const entry = map.get(et) ?? { w: 0, l: 0, d: 0 };
      if (m.result === MatchResult.Win) entry.w++;
      else if (m.result === MatchResult.Loss) entry.l++;
      else entry.d++;
      map.set(et, entry);
    }
    return Array.from(map.entries())
      .map(([eventType, { w, l, d }]) => {
        const total = w + l + d;
        return { eventType, wins: w, losses: l, draws: d, total, winRate: total > 0 ? Math.round((w / total) * 100) : 0 };
      })
      .filter((e) => e.total >= 2)
      .sort((a, b) => b.total - a.total);
  }, [filteredMatches]);

  // First half vs second half of career
  const halfComparison = useMemo(() => {
    if (filteredMatches.length < 10) return null;
    const sorted = inOrderPlayed(filteredMatches);
    const mid = Math.floor(sorted.length / 2);
    const first = sorted.slice(0, mid);
    const second = sorted.slice(mid);
    const wr = (arr: typeof filteredMatches) => {
      const w = arr.filter((m) => m.result === MatchResult.Win).length;
      return arr.length > 0 ? Math.round((w / arr.length) * 100) : 0;
    };
    return {
      firstCount: first.length,
      secondCount: second.length,
      firstWR: wr(first),
      secondWR: wr(second),
      diff: wr(second) - wr(first),
    };
  }, [filteredMatches]);

  // Rated vs Unrated
  const ratedComparison = useMemo(() => {
    const rated = filteredMatches.filter(isRatedMatch);
    const unrated = filteredMatches.filter((m) => !isRatedMatch(m));
    if (rated.length < 2 || unrated.length < 2) return null;
    const wr = (arr: typeof filteredMatches) => {
      const w = arr.filter((m) => m.result === MatchResult.Win).length;
      return arr.length > 0 ? Math.round((w / arr.length) * 100) : 0;
    };
    return { ratedCount: rated.length, unratedCount: unrated.length, ratedWR: wr(rated), unratedWR: wr(unrated) };
  }, [filteredMatches]);

  // Win Conditions breakdown
  const winConditionData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of filteredMatches) {
      if (m.winCondition) {
        counts[m.winCondition] = (counts[m.winCondition] || 0) + 1;
      }
    }
    const total = Object.values(counts).reduce((s, v) => s + v, 0);
    if (total < 5) return null;
    return Object.entries(counts)
      .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredMatches]);

  // Going First analysis
  const goingFirstData = useMemo(() => {
    const first = { w: 0, l: 0, d: 0, total: 0 };
    const second = { w: 0, l: 0, d: 0, total: 0 };
    for (const m of filteredMatches) {
      if (m.goingFirst === undefined) continue;
      const bucket = m.goingFirst ? first : second;
      bucket.total++;
      if (m.result === MatchResult.Win) bucket.w++;
      else if (m.result === MatchResult.Loss) bucket.l++;
      else bucket.d++;
    }
    if (first.total + second.total < 5) return null;
    return {
      first: { ...first, winRate: first.total > 0 ? Math.round((first.w / first.total) * 100) : 0 },
      second: { ...second, winRate: second.total > 0 ? Math.round((second.w / second.total) * 100) : 0 },
    };
  }, [filteredMatches]);

  // Streaks
  const streakInfo = useMemo(() => {
    return computeStreaks(inOrderPlayed(filteredMatches));
  }, [filteredMatches]);

  // Events played
  const eventStats = useMemo(() => computeEventStats(filteredMatches), [filteredMatches]);

  // Event type stats for "Best Event Type" card
  const eventTypeStats = useMemo(() => computeEventTypeStats(filteredMatches), [filteredMatches]);
  const bestEventType = useMemo(() => {
    const qualified = eventTypeStats.filter((e) => e.totalMatches >= 5);
    if (qualified.length === 0) return null;
    return qualified.reduce((best, e) => e.winRate > best.winRate ? e : best);
  }, [eventTypeStats]);

  // Unique heroes
  const uniqueHeroes = useMemo(() => new Set(filteredMatches.map((m) => m.heroPlayed)).size, [filteredMatches]);

  // Hero performance
  const heroStats = useMemo(() => computeHeroStats(filteredMatches).filter((h) => h.totalMatches >= 3), [filteredMatches]);

  // Cumulative record over time
  const cumulativeData = useMemo(() => {
    const sorted = inOrderPlayed(filteredMatches.filter((m) => m.result !== MatchResult.Bye));
    if (sorted.length === 0) return [];
    let wins = 0;
    let losses = 0;
    const step = Math.max(1, Math.floor(sorted.length / 100));
    const data: { index: number; date: string; wins: number; losses: number }[] = [];
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].result === MatchResult.Win) wins++;
      else if (sorted[i].result === MatchResult.Loss) losses++;
      if (i % step === 0 || i === sorted.length - 1) {
        data.push({ index: i + 1, date: sorted[i].date, wins, losses });
      }
    }
    return data;
  }, [filteredMatches]);

  // Event type win rate over time (monthly)
  const eventTypeOverTime = useMemo(() => {
    const sorted = [...filteredMatches]
      .filter((m) => m.result !== MatchResult.Bye)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    if (sorted.length === 0) return { data: [] as Record<string, unknown>[], eventTypes: [] as string[] };

    const monthMap = new Map<string, Map<string, { w: number; t: number }>>();
    const allTypes = new Set<string>();
    for (const m of sorted) {
      const d = localDate(m.date);
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const et = getEventType(m);
      allTypes.add(et);
      if (!monthMap.has(month)) monthMap.set(month, new Map());
      const etMap = monthMap.get(month)!;
      const cur = etMap.get(et) ?? { w: 0, t: 0 };
      cur.t++;
      if (m.result === MatchResult.Win) cur.w++;
      etMap.set(et, cur);
    }

    const etTotals = new Map<string, number>();
    for (const etMap of monthMap.values()) {
      for (const [et, { t }] of etMap) {
        etTotals.set(et, (etTotals.get(et) ?? 0) + t);
      }
    }
    const qualifiedTypes = [...etTotals.entries()]
      .filter(([, total]) => total >= 5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([et]) => et);

    if (qualifiedTypes.length === 0) return { data: [], eventTypes: [] };

    const data = [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, etMap]) => {
        const point: Record<string, unknown> = { month };
        for (const et of qualifiedTypes) {
          const stats = etMap.get(et);
          if (stats && stats.t >= 2) {
            point[et] = Math.round((stats.w / stats.t) * 100);
          }
        }
        return point;
      });

    return { data, eventTypes: qualifiedTypes };
  }, [filteredMatches]);

  // Best & worst opponent matchups
  const opponentMatchups = useMemo(() => {
    const aggMap = new Map<string, { w: number; l: number; d: number }>();
    for (const hero of computeHeroStats(filteredMatches)) {
      for (const mu of hero.matchups) {
        if (!mu.opponentHero || mu.opponentHero === "Unknown") continue;
        const cur = aggMap.get(mu.opponentHero) ?? { w: 0, l: 0, d: 0 };
        cur.w += mu.wins;
        cur.l += mu.losses;
        cur.d += mu.draws;
        aggMap.set(mu.opponentHero, cur);
      }
    }
    const all = [...aggMap.entries()]
      .map(([hero, { w, l, d }]) => {
        const total = w + l + d;
        return { hero, wins: w, losses: l, draws: d, total, winRate: total > 0 ? Math.round((w / total) * 100) : 0 };
      })
      .filter((m) => m.total >= 3);
    // No hero in both lists: with few opponents, the same 40% stood among the best and the toughest
    const best = all.filter((m) => m.winRate >= 50).sort((a, b) => b.winRate - a.winRate || b.total - a.total).slice(0, 5);
    return {
      best,
      worst: all.filter((m) => !best.includes(m)).sort((a, b) => a.winRate - b.winRate || b.total - a.total).slice(0, 5),
    };
  }, [filteredMatches]);

  // Venue performance
  const venueData = useMemo(() => {
    return computeVenueStats(filteredMatches)
      .filter((v) => v.venue !== "Unknown" && v.totalMatches >= 3);
  }, [filteredMatches]);

  // Tournament finishes
  const playoffFinishes = useMemo(() => computePlayoffFinishes(eventStats), [eventStats]);

  // Recent vs All-time comparison
  const recentVsAllTime = useMemo(() => {
    const nonBye = matches.filter((m) => m.result !== MatchResult.Bye);
    if (nonBye.length < 10) return null;
    const cutoff30 = new Date();
    cutoff30.setDate(cutoff30.getDate() - 30);
    const cutoffTime = cutoff30.getTime();
    const recent30 = nonBye.filter((m) => new Date(m.date).getTime() >= cutoffTime);
    if (recent30.length < 3) return null;
    const wr = (arr: typeof nonBye) => {
      const w = arr.filter((m) => m.result === MatchResult.Win).length;
      return arr.length > 0 ? Math.round((w / arr.length) * 100) : 0;
    };
    const allTimeWR = wr(nonBye);
    const recentWR = wr(recent30);
    return { recentCount: recent30.length, allTimeCount: nonBye.length, recentWR, allTimeWR, diff: recentWR - allTimeWR };
  }, [matches]);

  // Personal records
  const personalRecords = useMemo(() => {
    if (filteredMatches.length < 5) return null;
    const sorted = inOrderPlayed(filteredMatches);

    // Most matches in a single day
    const dayCounts = new Map<string, number>();
    for (const m of sorted) {
      const d = m.date.split("T")[0];
      dayCounts.set(d, (dayCounts.get(d) ?? 0) + 1);
    }
    let busiestDay = { date: "", count: 0 };
    for (const [date, count] of dayCounts) {
      if (count > busiestDay.count) busiestDay = { date, count };
    }

    // Longest loss streak
    const streaks = computeStreaks(sorted);

    // Total unique opponents
    const uniqueOpponents = countOpponents(filteredMatches);

    // Total events
    const totalEvents = eventStats.length;

    return {
      longestWinStreak: streaks.longestWinStreak,
      longestLossStreak: streaks.longestLossStreak,
      busiestDay,
      uniqueOpponents,
      totalEvents,
    };
  }, [filteredMatches, eventStats]);

  // Going first/second win rate per hero
  const goingFirstPerHero = useMemo(() => {
    const map = new Map<string, { firstW: number; firstT: number; secondW: number; secondT: number }>();
    for (const m of filteredMatches) {
      if (m.goingFirst === undefined || !m.heroPlayed || m.heroPlayed === "Unknown") continue;
      const cur = map.get(m.heroPlayed) ?? { firstW: 0, firstT: 0, secondW: 0, secondT: 0 };
      if (m.goingFirst) {
        cur.firstT++;
        if (m.result === MatchResult.Win) cur.firstW++;
      } else {
        cur.secondT++;
        if (m.result === MatchResult.Win) cur.secondW++;
      }
      map.set(m.heroPlayed, cur);
    }
    return [...map.entries()]
      .filter(([, s]) => s.firstT + s.secondT >= 5)
      .map(([hero, s]) => ({
        hero,
        firstWR: s.firstT > 0 ? Math.round((s.firstW / s.firstT) * 100) : 0,
        firstCount: s.firstT,
        secondWR: s.secondT > 0 ? Math.round((s.secondW / s.secondT) * 100) : 0,
        secondCount: s.secondT,
        diff: (s.firstT > 0 ? Math.round((s.firstW / s.firstT) * 100) : 0) - (s.secondT > 0 ? Math.round((s.secondW / s.secondT) * 100) : 0),
      }))
      .sort((a, b) => (b.firstCount + b.secondCount) - (a.firstCount + a.secondCount));
  }, [filteredMatches]);

  // Rating trajectory over the FULL history (never period-filtered — the walk
  // starts at 1200 and only makes sense end to end).
  const eloHistory = useMemo(() => computeEloHistory(matches), [matches]);
  const eloNow = useMemo(() => {
    const rating = eloHistory.length > 0 ? eloHistory[eloHistory.length - 1].rating : 1200;
    return { rating, tier: getEloTier(rating) };
  }, [eloHistory]);
  const eloPeak = useMemo(() => {
    let best = { rating: 1200, date: "" };
    for (const p of eloHistory) if (p.rating > best.rating) best = { rating: p.rating, date: p.date };
    return best;
  }, [eloHistory]);

  if (!isLoaded) {
    return <div className="h-8 w-48 bg-fab-surface rounded animate-pulse" />;
  }

  if (matchesError && matches.length === 0) return <MatchesTrouble onRetry={refreshMatches} />;

  if (matches.length < 2) {
    return (
      <div className="text-center py-16 text-fab-dim">
        <p className="text-lg mb-1">Not enough data yet</p>
        <p className="text-sm mb-4">
          {user ? "Import a few more matches and charts will appear here showing how your performance changes over time." : "Sign up and import your matches to see performance trends and charts."}
        </p>
        {!user && (
          <Link
            href="/login?sign-up"
            className="inline-block px-6 py-3 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
          >
            Sign Up to Get Started
          </Link>
        )}
      </div>
    );
  }

  const trendData = computeTrends(filteredMatches, granularity);
  const rollingData = computeRollingWinRate(filteredMatches, windowSize);

  // Format breakdown for pie chart
  const formatCounts = new Map<string, number>();
  for (const m of filteredMatches) {
    formatCounts.set(m.format, (formatCounts.get(m.format) ?? 0) + 1);
  }
  const pieData = Array.from(formatCounts.entries()).map(([name, value]) => ({
    name,
    value,
  }));

  return (
    <div className="space-y-4 sm:space-y-6">
      <HomeTabs />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-fab-gold/10 flex items-center justify-center ring-1 ring-inset ring-fab-gold/20">
            <TrendsIcon className="w-4 h-4 text-fab-gold" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fab-text leading-tight">My Stats</h1>
            <p className="text-xs text-fab-muted leading-tight">All your numbers in one place</p>
          </div>
        </div>
        {profile && matches.length >= 5 && (
          <button
            onClick={() => setShowShare(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-fab-gold/15 text-fab-gold text-xs font-medium rounded-lg hover:bg-fab-gold/25 transition-colors shrink-0"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
            </svg>
            Share
          </button>
        )}
      </div>

      {/* Filter Bar — sticky. On phones below the site's header, in two lines that scroll sideways. */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] md:top-0 z-30 -mx-4 px-4 py-2 bg-fab-bg/95 backdrop-blur-sm border-b border-transparent [&:not(:first-child)]:border-fab-border/30">
      <div className="flex gap-2 items-center max-md:overflow-x-auto scrollbar-hide max-md:*:shrink-0 md:flex-wrap">
        <select
          value={filterFormat}
          onChange={(e) => setFilterFormat(e.target.value)}
          className="bg-fab-surface border border-fab-border text-fab-text text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-fab-gold"
        >
          <option value="all">All Formats</option>
          {allFormats.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        <select
          value={filterEventType}
          onChange={(e) => setFilterEventType(e.target.value)}
          className="bg-fab-surface border border-fab-border text-fab-text text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-fab-gold"
        >
          <option value="all">All Event Types</option>
          {allEventTypes.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        {allHeroes.length > 1 && (
          <select
            value={filterHero}
            onChange={(e) => setFilterHero(e.target.value)}
            className="bg-fab-surface border border-fab-border text-fab-text text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-fab-gold"
          >
            <option value="all">All Heroes</option>
            {allHeroes.map((h) => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
        )}
        <div className="flex gap-0.5 bg-fab-surface border border-fab-border rounded-lg p-0.5">
          {([["all", "All Time"], ["6m", "6 Months"], ["3m", "3 Months"], ["30d", "30 Days"]] as const).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setFilterTimeRange(val)}
              className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                filterTimeRange === val
                  ? "bg-fab-gold/15 text-fab-gold"
                  : "text-fab-muted hover:text-fab-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {isFiltered && (
          <div className="flex items-center gap-2 max-md:order-first">
            <span className="text-xs text-fab-dim max-md:hidden">
              {filteredMatches.length} of {matches.length} matches
            </span>
            <button
              onClick={() => { setFilterFormat("all"); setFilterEventType("all"); setFilterHero("all"); setFilterTimeRange("all"); }}
              className="text-xs text-fab-gold hover:underline max-md:min-h-9 max-md:px-1"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Section Quick Nav */}
      <div className="mt-2 flex gap-1.5 max-md:overflow-x-auto scrollbar-hide md:flex-wrap">
        {[
          ["stats", "Overview"],
          ["rolling", "Win Rate"],
          ["heroes", "Heroes"],
          ["matchups", "Matchups"],
          ["records", "Records"],
          ["cumulative", "Cumulative"],
          ["venue", "Venues"],
          ["finishes", "Finishes"],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="shrink-0 whitespace-nowrap px-2 py-0.5 max-md:py-1.5 rounded text-[10px] max-md:text-xs font-medium text-fab-dim hover:text-fab-text hover:bg-fab-surface transition-colors"
          >
            {label}
          </button>
        ))}
      </div>
      </div>

      {filteredMatches.length < 2 && isFiltered ? (
        <div className="text-center py-12">
          <p className="text-fab-muted">Not enough matches for these filters.</p>
          <button
            onClick={() => { setFilterFormat("all"); setFilterEventType("all"); setFilterHero("all"); setFilterTimeRange("all"); }}
            className="mt-3 text-fab-gold hover:underline text-sm"
          >
            Clear Filters
          </button>
        </div>
      ) : (
      <>
      {/* Stat Cards — Row 1 */}
      <div id="section-stats" className="grid grid-cols-2 sm:grid-cols-4 gap-3 scroll-mt-40 md:scroll-mt-24">
        <StatCard label="Total Matches" value={filteredMatches.length.toString()} />
        <StatCard
          label="Overall Win Rate"
          value={`${Math.round((filteredMatches.filter((m) => m.result === MatchResult.Win).length / filteredMatches.length) * 100)}%`}
          color={filteredMatches.filter((m) => m.result === MatchResult.Win).length / filteredMatches.length >= 0.5 ? "win" : "loss"}
        />
        <StatCard
          label="Best Day"
          value={bestDay ? bestDay.day : "—"}
          sub={bestDay ? `${bestDay.winRate}% WR` : undefined}
        />
        {halfComparison && (
          <StatCard
            label="Improvement"
            value={`${halfComparison.diff >= 0 ? "+" : ""}${halfComparison.diff}%`}
            sub={`${halfComparison.firstWR}% → ${halfComparison.secondWR}%`}
            color={halfComparison.diff >= 0 ? "win" : "loss"}
          />
        )}
      </div>

      {/* Stat Cards — Row 2 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Events Played" value={eventStats.length.toString()} />
        <StatCard
          label="Win Streak"
          value={streakInfo.longestWinStreak.toString()}
          sub={streakInfo.currentStreak?.type === MatchResult.Win ? `${streakInfo.currentStreak.count} current` : undefined}
          color="win"
        />
        <StatCard label="Unique Heroes" value={uniqueHeroes.toString()} />
        {bestEventType && (
          <StatCard
            label="Best Event Type"
            value={bestEventType.eventType}
            sub={`${Math.round(bestEventType.winRate)}% WR (${bestEventType.totalMatches})`}
            color={bestEventType.winRate >= 50 ? "win" : "loss"}
          />
        )}
      </div>

      {/* Recent vs All-time */}
      {recentVsAllTime && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-sm font-semibold text-fab-text">Recent Form vs All-Time</h2>
            <span className="text-[10px] text-fab-dim bg-fab-bg px-1.5 py-0.5 rounded">Last 30 days</span>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-xs text-fab-dim mb-1">Recent</p>
              <p className={`text-2xl font-bold ${recentVsAllTime.recentWR >= 50 ? "text-fab-win" : "text-fab-loss"}`}>{recentVsAllTime.recentWR}%</p>
              <p className="text-[10px] text-fab-dim mt-0.5">{recentVsAllTime.recentCount} matches</p>
            </div>
            <div>
              <p className="text-xs text-fab-dim mb-1">All-Time</p>
              <p className={`text-2xl font-bold ${recentVsAllTime.allTimeWR >= 50 ? "text-fab-win" : "text-fab-loss"}`}>{recentVsAllTime.allTimeWR}%</p>
              <p className="text-[10px] text-fab-dim mt-0.5">{recentVsAllTime.allTimeCount} matches</p>
            </div>
            <div>
              <p className="text-xs text-fab-dim mb-1">Trend</p>
              <p className={`text-2xl font-bold ${recentVsAllTime.diff >= 0 ? "text-fab-win" : "text-fab-loss"}`}>
                {recentVsAllTime.diff >= 0 ? "+" : ""}{recentVsAllTime.diff}%
              </p>
              <p className="text-[10px] text-fab-dim mt-0.5">
                {recentVsAllTime.diff > 0 ? "Improving" : recentVsAllTime.diff < 0 ? "Declining" : "Steady"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Rolling Win Rate */}
      {rollingData.length > 0 && (
        <CollapsibleSection id="rolling" title="Rolling Win Rate" collapsed={collapsed} toggle={toggle}>
          <div className="flex justify-end mb-3">
            <div className="flex gap-1">
              {[5, 10, 20].map((w) => (
                <button
                  key={w}
                  onClick={() => setWindowSize(w)}
                  className={`px-2 py-1 rounded text-xs ${
                    windowSize === w
                      ? "bg-fab-gold/15 text-fab-gold"
                      : "text-fab-muted hover:text-fab-text"
                  }`}
                >
                  Last {w}
                </button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={rollingData}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="winRate"
                stroke={COLORS.gold}
                strokeWidth={2}
                dot={false}
                name="Win Rate %"
              />
            </LineChart>
          </ResponsiveContainer>
        </CollapsibleSection>
      )}

      {/* Rating History — always over the FULL history (a period filter would
          restart the walk at 1200 and lie about the trajectory) */}
      {eloHistory.length >= 10 && (
        <CollapsibleSection
          id="eloHistory"
          title="Rating History"
          subtitle="Site rating after every match, all time"
          collapsed={collapsed}
          toggle={toggle}
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fab-muted">
            <span>
              Current{" "}
              <span className="font-bold" style={{ color: eloNow.tier.color }}>
                {eloNow.rating} · {eloNow.tier.label}
              </span>
            </span>
            <span>
              Peak{" "}
              <span className="font-bold text-fab-text">{eloPeak.rating}</span>{" "}
              {eloPeak.date && (
                <span className="text-fab-dim">
                  ({localDate(eloPeak.date).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })})
                </span>
              )}
            </span>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={eloHistory}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.muted, fontSize: 11 }} minTickGap={40} />
              <YAxis domain={["dataMin - 30", "dataMax + 30"]} tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="rating" stroke={COLORS.gold} strokeWidth={2} dot={false} name="Rating" />
            </LineChart>
          </ResponsiveContainer>
        </CollapsibleSection>
      )}

      {/* Win Rate by Format + Event Type side by side */}
      {(formatWinRate.length > 0 || eventTypeWinRate.length > 1) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {formatWinRate.length > 0 && (
            <CollapsibleSection id="formatWR" title="Win Rate by Format" collapsed={collapsed} toggle={toggle}>
              <div className="space-y-3">
                {formatWinRate.map((f) => (
                  <Link key={f.format} href={`/events?format=${encodeURIComponent(f.format)}`} className="block hover:opacity-80 transition-opacity">
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-fab-text">{f.format}</span>
                      <span className="text-fab-dim">{f.wins}W-{f.losses}L{f.draws > 0 ? `-${f.draws}D` : ""} <span className={f.winRate >= 50 ? "text-fab-win font-medium" : "text-fab-loss font-medium"}>({f.winRate}%)</span></span>
                    </div>
                    <div className="h-2 bg-fab-bg rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${f.winRate >= 50 ? "bg-fab-win" : "bg-fab-loss"}`}
                        style={{ width: `${f.winRate}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {eventTypeWinRate.length > 1 && (
            <CollapsibleSection id="eventTypeWR" title="Win Rate by Event Type" collapsed={collapsed} toggle={toggle}>
              <div className="space-y-3">
                {eventTypeWinRate.map((e) => (
                  <Link key={e.eventType} href={`/events?type=${encodeURIComponent(e.eventType)}`} className="block hover:opacity-80 transition-opacity">
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-fab-text">{e.eventType}</span>
                      <span className="text-fab-dim">{e.wins}W-{e.losses}L{e.draws > 0 ? `-${e.draws}D` : ""} ({e.total}) <span className={e.winRate >= 50 ? "text-fab-win font-medium" : "text-fab-loss font-medium"}>{e.winRate}%</span></span>
                    </div>
                    <div className="h-2 bg-fab-bg rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${e.winRate >= 50 ? "bg-fab-win" : "bg-fab-loss"}`}
                        style={{ width: `${e.winRate}%` }}
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </CollapsibleSection>
          )}
        </div>
      )}

      {/* Hero Performance */}
      {heroStats.length > 0 && (
        <CollapsibleSection id="heroes" title="Hero Performance" subtitle="Win rate by hero played (min 3 matches)" collapsed={collapsed} toggle={toggle}>
          <div className="space-y-2.5">
            {heroStats.slice(0, 10).map((h) => (
              <Link key={h.heroName} href={`/events?hero=${encodeURIComponent(h.heroName)}`} className="block hover:opacity-80 transition-opacity">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-fab-text font-medium">{h.heroName}</span>
                  <span className="text-fab-dim">
                    {h.wins}W-{h.losses}L{h.draws > 0 ? `-${h.draws}D` : ""}{" "}
                    <span className={`font-medium ${h.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                      {Math.round(h.winRate)}%
                    </span>
                  </span>
                </div>
                <div className="h-2 bg-fab-bg rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${h.winRate >= 50 ? "bg-fab-win" : "bg-fab-loss"}`}
                    style={{ width: `${Math.min(h.winRate, 100)}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Best & Worst Opponent Matchups */}
      {(opponentMatchups.best.length > 0 || opponentMatchups.worst.length > 0) && (
        <div id="section-matchups" className="grid grid-cols-1 lg:grid-cols-2 gap-6 scroll-mt-40 md:scroll-mt-24">
          {opponentMatchups.best.length > 0 && (
            <CollapsibleSection id="bestMU" title="Best Matchups" subtitle="Your highest win rates against opponents' heroes (min 3 matches)" collapsed={collapsed} toggle={toggle}>
              <div className="space-y-2.5">
                {opponentMatchups.best.map((m) => (
                  <div key={m.hero}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-fab-text">{m.hero}</span>
                      <span className="text-fab-dim">
                        {m.wins}W-{m.losses}L{m.draws > 0 && `-${m.draws}D`}{" "}
                        <span className="text-fab-win font-medium">{m.winRate}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-fab-bg rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-fab-win" style={{ width: `${Math.min(m.winRate, 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {opponentMatchups.worst.length > 0 && (
            <CollapsibleSection id="worstMU" title="Toughest Matchups" subtitle="Your lowest win rates against opponents' heroes (min 3 matches)" collapsed={collapsed} toggle={toggle}>
              <div className="space-y-2.5">
                {opponentMatchups.worst.map((m) => (
                  <div key={m.hero}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-fab-text">{m.hero}</span>
                      <span className="text-fab-dim">
                        {m.wins}W-{m.losses}L{m.draws > 0 && `-${m.draws}D`}{" "}
                        <span className={`font-medium ${m.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>{m.winRate}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 bg-fab-bg rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${m.winRate >= 50 ? "bg-fab-win" : "bg-fab-loss"}`} style={{ width: `${Math.min(m.winRate, 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}
        </div>
      )}

      {/* Link to full matchup matrix */}
      {(opponentMatchups.best.length > 0 || opponentMatchups.worst.length > 0) && (
        <div className="flex justify-end -mt-3">
          <Link href="/matchups" className="text-xs text-fab-gold hover:text-fab-gold-light transition-colors">
            See full matchup matrix →
          </Link>
        </div>
      )}

      {/* Going First/Second per Hero */}
      {goingFirstPerHero.length > 0 && (
        <CollapsibleSection id="goingFirstHero" title="Turn Order by Hero" subtitle="Going first vs second win rate per hero (min 5 matches)" collapsed={collapsed} toggle={toggle}>
          <div className="space-y-3">
            {goingFirstPerHero.slice(0, 8).map((h) => (
              <div key={h.hero} className="flex items-center gap-3">
                <span className="text-sm text-fab-text font-medium w-36 truncate shrink-0">{h.hero}</span>
                <div className="flex-1 flex items-center gap-2">
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <span className="text-blue-400">1st: {h.firstWR}%</span>
                      <span className="text-fab-dim">({h.firstCount})</span>
                    </div>
                    <div className="h-1.5 bg-fab-bg rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-blue-400/70" style={{ width: `${h.firstWR}%` }} />
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <span className="text-purple-400">2nd: {h.secondWR}%</span>
                      <span className="text-fab-dim">({h.secondCount})</span>
                    </div>
                    <div className="h-1.5 bg-fab-bg rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-purple-400/70" style={{ width: `${h.secondWR}%` }} />
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold w-10 text-right shrink-0 ${h.diff > 0 ? "text-blue-400" : h.diff < 0 ? "text-purple-400" : "text-fab-dim"}`}>
                    {h.diff > 0 ? "+" : ""}{h.diff}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Personal Records */}
      {personalRecords && (
        <CollapsibleSection id="records" title="Personal Records" collapsed={collapsed} toggle={toggle}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-fab-bg rounded-lg p-3 text-center">
              <p className="text-[10px] text-fab-dim uppercase tracking-wider mb-1">Win Streak</p>
              <p className="text-xl font-bold text-fab-win">{personalRecords.longestWinStreak}</p>
              <p className="text-[10px] text-fab-dim">Best ever</p>
            </div>
            <div className="bg-fab-bg rounded-lg p-3 text-center">
              <p className="text-[10px] text-fab-dim uppercase tracking-wider mb-1">Loss Streak</p>
              <p className="text-xl font-bold text-fab-loss">{personalRecords.longestLossStreak}</p>
              <p className="text-[10px] text-fab-dim">Worst ever</p>
            </div>
            <div className="bg-fab-bg rounded-lg p-3 text-center">
              <p className="text-[10px] text-fab-dim uppercase tracking-wider mb-1">Busiest Day</p>
              <p className="text-xl font-bold text-fab-gold">{personalRecords.busiestDay.count}</p>
              <p className="text-[10px] text-fab-dim">matches in one day</p>
            </div>
            <div className="bg-fab-bg rounded-lg p-3 text-center">
              <p className="text-[10px] text-fab-dim uppercase tracking-wider mb-1">Opponents</p>
              <p className="text-xl font-bold text-fab-gold">{personalRecords.uniqueOpponents}</p>
              <p className="text-[10px] text-fab-dim">unique players faced</p>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {/* Cumulative Record */}
      {cumulativeData.length > 2 && (
        <CollapsibleSection id="cumulative" title="Cumulative Record" collapsed={collapsed} toggle={toggle}>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={cumulativeData}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="date" tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <YAxis tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={((value: number, name: string) => {
                  return [value, name === "wins" ? "Wins" : "Losses"];
                }) as any}
              />
              <Area type="monotone" dataKey="wins" stroke={COLORS.win} fill={COLORS.win} fillOpacity={0.15} strokeWidth={2} name="wins" />
              <Area type="monotone" dataKey="losses" stroke={COLORS.loss} fill={COLORS.loss} fillOpacity={0.15} strokeWidth={2} name="losses" />
              <Legend formatter={(value: string) => value === "wins" ? "Wins" : "Losses"} />
            </AreaChart>
          </ResponsiveContainer>
        </CollapsibleSection>
      )}

      {/* Matches Over Time */}
      <CollapsibleSection id="matchesOverTime" title="Matches Over Time" collapsed={collapsed} toggle={toggle}>
        <div className="flex justify-end mb-3">
          <div className="flex gap-1">
            {(["weekly", "monthly"] as const).map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={`px-2 py-1 rounded text-xs ${
                  granularity === g
                    ? "bg-fab-gold/15 text-fab-gold"
                    : "text-fab-muted hover:text-fab-text"
                }`}
              >
                {g === "weekly" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={trendData}>
            <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
            <XAxis dataKey="label" tick={{ fill: COLORS.muted, fontSize: 11 }} />
            <YAxis tick={{ fill: COLORS.muted, fontSize: 11 }} />
            <Tooltip
              contentStyle={tooltipStyle}
              labelFormatter={(label, bars) => {
                const played = bars[0]?.payload.matches ?? 0;
                return `${granularity === "weekly" ? "Week of " : ""}${label}: ${played} ${played === 1 ? "match" : "matches"}`;
              }}
            />
            <Bar dataKey="wins" fill={COLORS.win} name="Wins" stackId="a" />
            <Bar dataKey="draws" fill={COLORS.draw} name="Draws" stackId="a" />
            <Bar dataKey="losses" fill={COLORS.loss} name="Losses" stackId="a" />
            <Legend />
          </BarChart>
        </ResponsiveContainer>
      </CollapsibleSection>

      {/* Event Type Performance Over Time */}
      {eventTypeOverTime.data.length > 1 && eventTypeOverTime.eventTypes.length > 0 && (
        <CollapsibleSection id="eventTypeOverTime" title="Event Type Performance Over Time" subtitle="Monthly win rate by event type (min 2 matches/month)" collapsed={collapsed} toggle={toggle}>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={eventTypeOverTime.data}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="month" tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={((value: number) => [`${value}%`, undefined]) as any}
              />
              {eventTypeOverTime.eventTypes.map((et) => (
                <Line
                  key={et}
                  type="monotone"
                  dataKey={et}
                  stroke={EVENT_TYPE_COLORS[et] || COLORS.muted}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                  name={et}
                />
              ))}
              <Legend />
            </LineChart>
          </ResponsiveContainer>
        </CollapsibleSection>
      )}

      {/* Win Rate by Day of Week */}
      {dayOfWeekData.length > 1 && (
        <CollapsibleSection id="dayOfWeek" title="Win Rate by Day of Week" collapsed={collapsed} toggle={toggle}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={dayOfWeekData}>
              <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
              <XAxis dataKey="day" tick={{ fill: COLORS.muted, fontSize: 12 }} />
              <YAxis domain={[0, 100]} tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={((value: number, name: string) => {
                  if (name === "winRate") return [`${value}%`, "Win Rate"];
                  return [value, name];
                }) as any}
              />
              <Bar dataKey="winRate" name="winRate" radius={[4, 4, 0, 0]}>
                {dayOfWeekData.map((entry, i) => (
                  <Cell key={i} fill={entry.winRate >= 50 ? COLORS.win : COLORS.loss} fillOpacity={0.7} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-fab-dim justify-center">
            {dayOfWeekData.map((d) => (
              <span key={d.day}>{d.day}: {d.total} matches</span>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Venue Performance */}
      {venueData.length >= 2 && (
        <CollapsibleSection id="venue" title="Venue Performance" subtitle="Win rate by location (min 3 matches)" collapsed={collapsed} toggle={toggle}>
          <div className="space-y-3">
            {venueData.slice(0, 8).map((v) => (
              <Link key={v.venue} href={`/events?venue=${encodeURIComponent(v.venue)}`} className="block hover:opacity-80 transition-opacity">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-fab-text truncate mr-3">{v.venue}</span>
                  <span className="text-fab-dim shrink-0">
                    {v.wins}W-{v.losses}L{v.draws > 0 && `-${v.draws}D`} ({v.totalMatches}){" "}
                    <span className={`font-medium ${v.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                      {Math.round(v.winRate)}%
                    </span>
                  </span>
                </div>
                <div className="h-2 bg-fab-bg rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${v.winRate >= 50 ? "bg-fab-win" : "bg-fab-loss"}`}
                    style={{ width: `${v.winRate}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Tournament Finishes Timeline */}
      {playoffFinishes.length > 0 && (
        <CollapsibleSection id="finishes" title="Tournament Finishes" subtitle="Your competitive playoff placements over time" collapsed={collapsed} toggle={toggle}>
          <div className="space-y-2">
            {playoffFinishes.map((f, i) => (
              <div key={`${f.eventName}-${f.eventDate}-${i}`} className="flex items-center gap-3 py-1.5 border-b border-fab-border last:border-0">
                <div
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: FINISH_COLORS[f.type] }}
                />
                <span className="text-xs text-fab-dim w-20 shrink-0">{f.eventDate}</span>
                <span
                  className="text-xs font-semibold w-16 shrink-0"
                  style={{ color: FINISH_COLORS[f.type] }}
                >
                  {FINISH_LABELS[f.type]}
                </span>
                <span className="text-sm text-fab-text truncate">{f.eventName}</span>
                {f.hero && <span className="text-xs text-fab-muted shrink-0 ml-auto">{f.hero}</span>}
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}

      {/* Rated vs Unrated Comparison */}
      {ratedComparison && (
        <CollapsibleSection id="rated" title="Rated vs Casual" collapsed={collapsed} toggle={toggle}>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <p className="text-xs text-fab-dim uppercase tracking-wider mb-1">Rated</p>
              <p className={`text-2xl font-bold ${ratedComparison.ratedWR >= 50 ? "text-fab-win" : "text-fab-loss"}`}>{ratedComparison.ratedWR}%</p>
              <p className="text-xs text-fab-dim mt-0.5">{ratedComparison.ratedCount} matches</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-fab-dim uppercase tracking-wider mb-1">Casual</p>
              <p className={`text-2xl font-bold ${ratedComparison.unratedWR >= 50 ? "text-fab-win" : "text-fab-loss"}`}>{ratedComparison.unratedWR}%</p>
              <p className="text-xs text-fab-dim mt-0.5">{ratedComparison.unratedCount} matches</p>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {/* Win Conditions + Going First side by side */}
      {(winConditionData || goingFirstData) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {winConditionData && (
            <CollapsibleSection id="winConditions" title="Win Conditions" subtitle="How your matches are decided" collapsed={collapsed} toggle={toggle}>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={winConditionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={85}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {winConditionData.map((_, i) => (
                      <Cell key={i} fill={["#ef4444", "#8b5cf6", "#f59e0b", "#3b82f6", "#64748b"][i % 5]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </CollapsibleSection>
          )}

          {goingFirstData && (
            <CollapsibleSection id="goingFirst" title="Turn Order Analysis" subtitle="Win rate going first vs second" collapsed={collapsed} toggle={toggle}>
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center">
                  <p className="text-xs text-blue-400 uppercase tracking-wider mb-1">First</p>
                  <p className={`text-2xl font-bold ${goingFirstData.first.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                    {goingFirstData.first.winRate}%
                  </p>
                  <p className="text-xs text-fab-dim mt-0.5">
                    {goingFirstData.first.w}W-{goingFirstData.first.l}L{goingFirstData.first.d > 0 ? `-${goingFirstData.first.d}D` : ""} ({goingFirstData.first.total})
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-purple-400 uppercase tracking-wider mb-1">Second</p>
                  <p className={`text-2xl font-bold ${goingFirstData.second.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                    {goingFirstData.second.winRate}%
                  </p>
                  <p className="text-xs text-fab-dim mt-0.5">
                    {goingFirstData.second.w}W-{goingFirstData.second.l}L{goingFirstData.second.d > 0 ? `-${goingFirstData.second.d}D` : ""} ({goingFirstData.second.total})
                  </p>
                </div>
              </div>
              {goingFirstData.first.total > 0 && goingFirstData.second.total > 0 && (
                <div className="mt-4 pt-3 border-t border-fab-border/30 text-center">
                  <p className="text-xs text-fab-muted">
                    Advantage:{" "}
                    <span className={goingFirstData.first.winRate >= goingFirstData.second.winRate ? "text-blue-400 font-medium" : "text-purple-400 font-medium"}>
                      {goingFirstData.first.winRate >= goingFirstData.second.winRate ? "Going First" : "Going Second"}
                      {" "}(+{Math.abs(goingFirstData.first.winRate - goingFirstData.second.winRate)}%)
                    </span>
                  </p>
                </div>
              )}
            </CollapsibleSection>
          )}
        </div>
      )}

      {/* Format Breakdown (pie) */}
      <CollapsibleSection id="formatPie" title="Format Breakdown" collapsed={collapsed} toggle={toggle}>
        <ResponsiveContainer width="100%" height={250}>
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={100}
              dataKey="value"
              label={({ name, value }) => `${name}: ${value}`}
            >
              {pieData.map((_, i) => (
                <Cell key={i} fill={FORMAT_COLORS[i % FORMAT_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </CollapsibleSection>
      </>
      )}

      {/* Share Modal */}
      {showShare && profile && (() => {
        const totalWins = filteredMatches.filter((m) => m.result === MatchResult.Win).length;
        const totalLosses = filteredMatches.filter((m) => m.result === MatchResult.Loss).length;
        const totalDraws = filteredMatches.length - totalWins - totalLosses;
        const topHero = heroStats.length > 0 ? heroStats[0] : null;
        return (
          <TrendsShareModal
            data={{
              playerName: profile.displayName || "Player",
              totalMatches: filteredMatches.length,
              winRate: filteredMatches.length > 0 ? Math.round((totalWins / filteredMatches.length) * 100) : 0,
              wins: totalWins,
              losses: totalLosses,
              draws: totalDraws,
              longestWinStreak: streakInfo.longestWinStreak,
              eventsPlayed: eventStats.length,
              uniqueHeroes,
              topHero: topHero ? { name: topHero.heroName, winRate: Math.round(topHero.winRate), matches: topHero.totalMatches } : undefined,
              recentTrend: recentVsAllTime?.diff,
              teamName: myTeam?.name,
              teamIconUrl: myTeam?.iconUrl,
            }}
            onClose={() => setShowShare(false)}
          />
        );
      })()}
    </div>
  );
}

// ── Collapsible Section ──

function CollapsibleSection({ id, title, subtitle, collapsed, toggle, children }: {
  id: string;
  title: string;
  subtitle?: string;
  collapsed: Set<string>;
  toggle: (id: string) => void;
  children: React.ReactNode;
}) {
  const isCollapsed = collapsed.has(id);
  return (
    <div id={`section-${id}`} className="bg-fab-surface border border-fab-border rounded-lg overflow-hidden scroll-mt-40 md:scroll-mt-24">
      <button
        onClick={() => toggle(id)}
        className="w-full flex items-center justify-between px-4 py-3 group hover:bg-fab-surface-hover/50 transition-colors"
      >
        <div>
          <h2 className="text-sm font-semibold text-fab-text text-left">{title}</h2>
          {subtitle && <p className="text-xs text-fab-dim text-left">{subtitle}</p>}
        </div>
        <svg
          className={`w-4 h-4 text-fab-muted group-hover:text-fab-text transition-transform shrink-0 ml-3 ${isCollapsed ? "" : "rotate-180"}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      {!isCollapsed && (
        <div className="px-4 pb-4">
          {children}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: "win" | "loss" }) {
  return (
    <div className="bg-fab-surface border border-fab-border rounded-lg p-3">
      <p className="text-xs text-fab-dim uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-xl font-bold ${color === "win" ? "text-fab-win" : color === "loss" ? "text-fab-loss" : "text-fab-gold"}`}>{value}</p>
      {sub && <p className="text-xs text-fab-dim mt-0.5">{sub}</p>}
    </div>
  );
}
