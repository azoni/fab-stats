"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, RotateCw, Share2 } from "lucide-react";
import { AllGamesShareCard } from "@/components/games/AllGamesShareCard";
import { DayProgress } from "@/components/games/DayProgress";
import { useGameDay } from "@/components/games/GameDay";
import { GameIcon } from "@/components/games/GameIcon";
import { useAuth } from "@/contexts/AuthContext";
import { usePlayedDays } from "@/hooks/usePlayedDays";
import { useTimeLeft, useToday } from "@/hooks/useToday";
import { VISIBLE_GAMES } from "@/lib/games";
import { completedOn, isUnderWay } from "@/lib/games/saved";
import { computeStreakFromDates } from "@/lib/games/streak";

const NEXT =
  "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-fab-gold px-4 py-2 text-sm font-bold text-fab-bg transition-all hover:brightness-110";

/** What comes after a game: its result, and below it where to go on. */
export function GameOver({ slug, children }: { slug: string; children: ReactNode }) {
  const { finishedBefore, isOver, toToday } = useGameDay();
  const today = useToday();
  const timeLeft = useTimeLeft();
  const { user } = useAuth();
  const streak = computeStreakFromDates(usePlayedDays());
  const [isSharing, setIsSharing] = useState(false);

  // The result takes its place below the puzzle, on most screens out of sight
  const box = useRef<HTMLDivElement>(null);
  const isNew = useRef(!finishedBefore.includes(slug));
  useEffect(() => {
    if (!isNew.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, []);

  // From the game on this page on, and round to the first
  const at = VISIBLE_GAMES.findIndex((game) => game.slug === slug) + 1;
  const [next, ...others] = [...VISIBLE_GAMES.slice(at), ...VISIBLE_GAMES.slice(0, at)].filter(
    (game) => !completedOn(game.slug, today),
  );
  const open = next ? others.length + 1 : 0;

  return (
    <div ref={box} className="mt-4 scroll-mb-24 scroll-mt-20 space-y-3 md:scroll-mb-4 md:scroll-mt-4">
      {children}

      <section
        aria-label="Today's games"
        className="space-y-3 rounded-lg border border-fab-border bg-fab-surface p-4 text-sm"
      >
        <DayProgress done={VISIBLE_GAMES.length - open} of={VISIBLE_GAMES.length} streak={streak} />

        {isOver ? (
          <button onClick={toToday} className={NEXT}>
            <RotateCw className="h-4 w-4" />
            New puzzles are up. Play the new one
          </button>
        ) : next ? (
          <Link href={next.href} className={NEXT}>
            <GameIcon game={next} />
            {isUnderWay(next.slug, today) ? "Go on with" : "Next:"} {next.label}
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <button onClick={() => setIsSharing(true)} className={NEXT}>
            <Share2 className="h-4 w-4" />
            All done! Share your day
          </button>
        )}

        {!isOver && others.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {others.map((game) => (
              <li key={game.slug}>
                <Link
                  href={game.href}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-fab-border/70 bg-fab-bg/40 px-2.5 text-xs font-medium text-fab-muted transition-colors hover:border-fab-gold/40 hover:text-fab-text"
                >
                  <GameIcon game={game} className={`h-3.5 w-3.5 ${game.color}`} />
                  {game.label}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-1 text-xs leading-5 text-fab-muted">
          {!isOver && (
            <p>
              New puzzles in {timeLeft}.{streak === 1 && " Play tomorrow too, and it's 2 days in a row."}
            </p>
          )}
          {!user && (
            <p>
              Your streak is only kept in this browser.{" "}
              <Link
                href="/login?sign-up"
                className="font-semibold text-fab-gold transition-colors hover:text-fab-gold-light"
              >
                With a free account
              </Link>{" "}
              it counts on all your devices.
            </p>
          )}
        </div>
      </section>

      {isSharing && <AllGamesShareCard onClose={() => setIsSharing(false)} streak={streak} />}
    </div>
  );
}
