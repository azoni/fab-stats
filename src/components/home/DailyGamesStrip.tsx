"use client";

/**
 * Slim daily-games bar for the logged-in home. The logged-OUT home advertises
 * the games; the logged-in home never mentioned them, so the daily loop only
 * existed for people who found the Extras tab. localStorage-only — no reads.
 */
import Link from "next/link";
import { ChevronRight, Gamepad2 } from "lucide-react";
import { VISIBLE_GAMES } from "@/lib/games";
import { completedOn } from "@/lib/games/saved";
import { computeStreakFromDates, playedDays } from "@/lib/games/streak";
import { useAuth } from "@/contexts/AuthContext";
import { useToday } from "@/hooks/useToday";

export function DailyGamesStrip() {
  const { user } = useAuth();
  const today = useToday();
  if (!today) return null;

  const total = VISIBLE_GAMES.length;
  const done = VISIBLE_GAMES.filter((g) => completedOn(g.slug, today)).length;
  const streak = computeStreakFromDates(playedDays(user?.uid ?? null));
  const allDone = done >= total;

  return (
    <Link
      href="/games"
      className="flex items-center gap-3 rounded-lg border border-fab-border bg-fab-surface px-4 py-2.5 transition-colors hover:border-fab-gold/40"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-fab-gold/25 bg-fab-gold/10 text-fab-gold">
        <Gamepad2 className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm text-fab-text">
        <span className="font-semibold">Daily games</span>{" "}
        <span className="text-fab-muted">
          {allDone
            ? `— all ${total} done today`
            : done > 0
              ? `— ${done} of ${total} played, ${total - done} left`
              : "— today's puzzles are up"}
        </span>
        {streak > 1 && <span className="ml-1.5 text-fab-gold">🔥 {streak}-day streak</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-fab-dim" />
    </Link>
  );
}
