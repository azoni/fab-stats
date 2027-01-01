"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Share2, XCircle } from "lucide-react";
import { VISIBLE_GAMES, type GameEntry } from "@/lib/games";
import { AllGamesShareCard } from "@/components/games/AllGamesShareCard";
import { DayProgress } from "@/components/games/DayProgress";
import { GameIcon } from "@/components/games/GameIcon";
import { StreakCalendar } from "@/components/games/StreakCalendar";
import { usePlayedDays } from "@/hooks/usePlayedDays";
import { useTimeLeft, useToday } from "@/hooks/useToday";
import { getHeroPortraitUrl } from "@/lib/heroes";
import { cdnImageUrl, swapToOriginalOnce } from "@/lib/image-cdn";
import { completedOn, isUnderWay, resultOf } from "@/lib/games/saved";
import { computeStreakFromDates } from "@/lib/games/streak";

// Iconic heroes with reliable portrait art, used as a decorative right-bleed accent
// on each game card. Assigned deterministically per slug so a game always shows the
// same face. Purely ambient FaB flavor — a broken/missing portrait just hides itself.
const ACCENT_HEROES = [
  "Dorinthea Ironsong",
  "Bravo",
  "Katsu",
  "Kano",
  "Briar",
  "Fai",
  "Dromai",
  "Prism",
  "Boltyn",
  "Iyslander",
  "Rhinar",
  "Lexi",
];
function accentFor(slug: string): string | undefined {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return getHeroPortraitUrl(ACCENT_HEROES[h % ACCENT_HEROES.length]) || undefined;
}

/** Midnight UTC on the player's clock. Empty in the HTML, and for who lives by UTC. */
function useChangeTime(): string {
  return useSyncExternalStore(
    () => () => {},
    () =>
      new Date().getTimezoneOffset() === 0
        ? ""
        : new Date(Math.ceil(Date.now() / 86_400_000) * 86_400_000).toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          }),
    () => "",
  );
}

export default function GamesPage() {
  const today = useToday();
  const timeLeft = useTimeLeft();
  const changeTime = useChangeTime();
  const days = usePlayedDays();
  const streak = computeStreakFromDates(days);
  const done = VISIBLE_GAMES.filter((game) => completedOn(game.slug, today)).length;
  const [isSharing, setIsSharing] = useState(false);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <section className="fab-page-hero flex flex-col gap-4 rounded-xl border border-fab-border/80 bg-fab-surface/85 p-4 sm:p-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-black text-fab-text sm:text-3xl">Daily Games</h1>
          <p className="mt-1 max-w-xl text-sm leading-6 text-fab-muted">
            Short puzzles about Flesh and Blood. New ones are up every day at midnight UTC
            {changeTime && `, which is ${changeTime} for you`}.
          </p>
        </div>
        <div className="lg:w-80">
          <DayProgress done={done} of={VISIBLE_GAMES.length} streak={streak} />
          <div className="mt-2 flex min-h-8 items-center justify-between gap-3 text-xs text-fab-muted">
            <p>
              {done === 0 && streak > 0 && "Play one today to keep your streak. "}
              {timeLeft && `New ones in ${timeLeft}.`}
            </p>
            {done >= 2 && (
              <button
                onClick={() => setIsSharing(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-fab-gold/35 bg-fab-gold/15 px-3 py-1.5 font-bold text-fab-gold transition-colors hover:bg-fab-gold/25"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share your day
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
        {VISIBLE_GAMES.map((game) => (
          <GameCard key={game.slug} game={game} today={today} />
        ))}
      </div>

      {days.length > 0 && (
        <div className="sm:max-w-sm">
          <StreakCalendar playedDates={new Set(days)} />
        </div>
      )}

      {isSharing && <AllGamesShareCard onClose={() => setIsSharing(false)} streak={streak} />}
    </div>
  );
}

function GameCard({ game, today }: { game: GameEntry; today: string }) {
  const accent = accentFor(game.slug);
  const result = resultOf(game.slug, today);
  return (
    <Link
      href={game.href}
      className="group relative flex gap-3 overflow-hidden rounded-xl border border-fab-border/80 bg-fab-surface/85 p-3 sm:min-h-28 sm:p-4"
    >
      {/* Right-bleed hero art (decorative), brightening on hover */}
      {accent && (
        <img
          src={cdnImageUrl(accent, { w: 320, q: 60 })}
          alt=""
          aria-hidden
          loading="lazy"
          className="pointer-events-none absolute -right-2 top-1/2 h-[128%] w-28 -translate-y-1/2 object-cover object-top opacity-[0.13] grayscale transition-all duration-300 group-hover:opacity-25 group-hover:grayscale-0"
          style={{
            maskImage: "linear-gradient(270deg,#000,transparent 92%)",
            WebkitMaskImage: "linear-gradient(270deg,#000,transparent 92%)",
          }}
          onError={(e) => {
            if (swapToOriginalOnce(e.currentTarget as HTMLImageElement, accent)) return;
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-fab-border/70 bg-fab-bg/65 transition-colors group-hover:border-fab-gold/40 ${game.color}`}
      >
        <GameIcon game={game} className="h-5 w-5" />
      </span>
      <div className="relative min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-black text-fab-text transition-colors group-hover:text-fab-gold">
            {game.label}
          </h2>
          {result ? (
            <span
              className={`flex shrink-0 items-center gap-1 text-xs font-bold ${result.won ? "text-fab-win" : "text-fab-loss"}`}
            >
              {result.text}
              {result.won ? (
                <CheckCircle2 className="h-4 w-4" aria-label="won" />
              ) : (
                <XCircle className="h-4 w-4" aria-label="lost" />
              )}
            </span>
          ) : (
            isUnderWay(game.slug, today) && <span className="shrink-0 text-xs font-bold text-fab-gold">Go on</span>
          )}
        </div>
        <p className="mt-0.5 text-sm leading-5 text-fab-muted">{game.description}</p>
      </div>
    </Link>
  );
}
