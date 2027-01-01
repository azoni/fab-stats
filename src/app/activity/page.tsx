"use client";
import { useMemo, useEffect, useState } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCommunityStats } from "@/hooks/useCommunityStats";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { useMatches } from "@/hooks/useMatches";
import { computeRankMap, computeEventTierMap, computeUnderlineTierMap } from "@/lib/leaderboard-ranks";
import { computeEventStats, computePlayoffFinishes } from "@/lib/stats";
import { getUnlockedColors } from "@/lib/comment-format";
import { getActivePrediction } from "@/lib/polls";
import { getEventShowcase } from "@/lib/event-showcase";
import { ActivityFeed } from "@/components/home/ActivityFeed";
import { CommunityHighlights } from "@/components/home/CommunityHighlights";
import { EventShowcase } from "@/components/home/EventShowcase";
import type { Poll, EventShowcaseConfig } from "@/types";

function formatCompact(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat("en-US", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
}

interface ActivityStatProps {
  label: string;
  value: string;
  title?: string;
  tone?: "gold" | "green" | "blue" | "rose";
  className?: string;
}

function ActivityStat({ label, value, title, tone = "gold", className = "" }: ActivityStatProps) {
  const toneClass = {
    gold: "text-fab-gold",
    green: "text-emerald-300",
    blue: "text-sky-300",
    rose: "text-rose-300",
  }[tone];

  return (
    <div
      title={title}
      className={`rounded-xl border border-fab-border/70 bg-fab-bg/45 px-3 py-2.5 shadow-inner shadow-black/10 sm:px-4 sm:py-3 ${className}`}
    >
      <p className={`text-lg font-black leading-none sm:text-xl ${toneClass}`}>{value}</p>
      <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em] text-fab-dim sm:text-[10px] sm:tracking-[0.16em]">{label}</p>
    </div>
  );
}

function SignedOutActivityPanel() {
  return (
    <div className="overflow-hidden rounded-xl border border-fab-border/80 bg-fab-bg/45">
      <div className="border-b border-fab-border/70 bg-fab-surface/65 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-fab-gold/30 bg-fab-gold/10 text-fab-gold">
            <Activity className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-fab-text">Join the live feed</h2>
            <p className="text-sm text-fab-muted">Follow players, react to finishes, and keep up with imports from the community.</p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-5 md:grid-cols-[1fr_auto] md:items-center">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-sm font-bold text-fab-text">Follow friends</p>
            <p className="mt-1 text-xs text-fab-muted">Build a cleaner feed around people you care about.</p>
          </div>
          <div>
            <p className="text-sm font-bold text-fab-text">Track finishes</p>
            <p className="mt-1 text-xs text-fab-muted">See new Top 8s, wins, and event results as they land.</p>
          </div>
          <div>
            <p className="text-sm font-bold text-fab-text">Compare momentum</p>
            <p className="mt-1 text-xs text-fab-muted">Jump into profiles, teams, and rankings from the feed.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 md:justify-end">
          <Link href="/login" className="rounded-lg bg-fab-gold px-4 py-2 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light">
            Sign In
          </Link>
          <Link href="/leaderboard" className="rounded-lg border border-fab-border px-4 py-2 text-sm font-bold text-fab-text transition-colors hover:border-fab-gold/60 hover:text-fab-gold">
            Browse Rankings
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ActivityPage() {
  const { user } = useAuth();
  const { userCount, matchCount, addedThisWeek } = useCommunityStats();
  const { matches } = useMatches();
  // Rank/tier maps + CommunityHighlights (weekly hero mix, recent top 8s) all
  // read fields the compact snapshot carries.
  const { entries: lbEntries } = useLeaderboard("withMe", { compact: true });

  const [activePrediction, setActivePrediction] = useState<Poll | null>(null);
  const [showcaseConfig, setShowcaseConfig] = useState<EventShowcaseConfig | null>(null);
  useEffect(() => {
    getActivePrediction().then(setActivePrediction);
    getEventShowcase().then(setShowcaseConfig);
  }, []);

  const rankMap = useMemo(() => computeRankMap(lbEntries), [lbEntries]);
  const eventTierMap = useMemo(() => computeEventTierMap(lbEntries), [lbEntries]);
  const underlineTierMap = useMemo(() => computeUnderlineTierMap(lbEntries), [lbEntries]);
  const heroCompletionMap = useMemo(() => new Map(lbEntries.map((e) => [e.userId, e.heroCompletionPct ?? 0])), [lbEntries]);

  const eventStats = useMemo(() => computeEventStats(matches), [matches]);
  const playoffFinishes = useMemo(() => computePlayoffFinishes(eventStats), [eventStats]);
  const pulseStats = useMemo(() => {
    const activePlayers = lbEntries.filter((e) => e.weeklyMatches > 0 || e.monthlyMatches > 0).length;
    const publicProfiles = lbEntries.filter((e) => e.isPublic).length;
    const rankedPlayers = lbEntries.filter((e) => (e.ratedMatches ?? 0) >= 20 || (e.totalMatches ?? 0) >= 20).length;
    const totalTop8s = lbEntries.reduce((sum, e) => sum + (e.totalTop8s ?? 0), 0);

    return {
      players: userCount || publicProfiles,
      matches: matchCount || lbEntries.reduce((sum, e) => sum + (e.totalMatches ?? 0), 0),
      publicProfiles,
      rankedPlayers,
      activePlayers,
      totalTop8s,
    };
  }, [lbEntries, matchCount, userCount]);
  const unlockedColors = useMemo(() => {
    if (!user) return [];
    const myLb = lbEntries.find((e) => e.userId === user.uid);
    return getUnlockedColors(
      myLb?.totalMatches ?? matches.length,
      myLb?.totalTop8s ?? 0,
      playoffFinishes
    );
  }, [user, lbEntries, matches.length, playoffFinishes]);

  return (
    <div className="relative space-y-6">
      <div className="pointer-events-none absolute inset-x-0 -top-28 h-80 bg-[radial-gradient(ellipse_55%_45%_at_50%_0%,rgba(245,179,57,0.12),transparent_68%)]" />

      <section className="relative hidden items-center justify-between gap-4 rounded-xl border border-fab-border/80 bg-fab-surface/80 p-4 shadow-[0_16px_48px_rgba(0,0,0,0.18)] backdrop-blur sm:flex">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-fab-gold">Community pulse</p>
          <h1 className="mt-1 text-2xl font-black tracking-normal text-fab-text">Activity</h1>
        </div>
        <div className="grid min-w-[22rem] grid-cols-3 gap-2 lg:min-w-[28rem]">
          <ActivityStat label="Players" value={formatCompact(pulseStats.players)} />
          <ActivityStat label="Matches" value={formatCompact(pulseStats.matches)} tone="green" />
          <ActivityStat
            label="This Week"
            value={addedThisWeek > 0 ? `+${formatCompact(addedThisWeek)}` : "–"}
            title="Matches added in the last 7 days"
            tone="blue"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded-xl border border-fab-border/80 bg-fab-surface/80 p-4 shadow-[0_16px_48px_rgba(0,0,0,0.22)] backdrop-blur sm:p-5">
          {user ? (
            <ActivityFeed rankMap={rankMap} eventTierMap={eventTierMap} underlineTierMap={underlineTierMap} heroCompletionMap={heroCompletionMap} />
          ) : (
            <SignedOutActivityPanel />
          )}
        </section>

        <aside className="space-y-5">
          {showcaseConfig?.active && (
            <section className="rounded-xl border border-fab-border/80 bg-fab-surface/80 p-4 shadow-[0_16px_48px_rgba(0,0,0,0.18)] backdrop-blur">
              <EventShowcase
                config={showcaseConfig}
                activePrediction={activePrediction}
                rankMap={rankMap}
                unlockedColors={unlockedColors}
              />
            </section>
          )}

          <CommunityHighlights entries={lbEntries} />
        </aside>
      </div>
    </div>
  );
}
