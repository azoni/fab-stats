"use client";
import { getHeroByName } from "@/lib/heroes";
import { HeroImg } from "@/components/heroes/HeroImg";
import { localDate } from "@/lib/constants";
import type { MatchRecord } from "@/types";
import { MatchResult } from "@/types";
import { splitNotes } from "@/lib/match-notes";

interface FeaturedMatchCardProps {
  match: MatchRecord;
  hideOpponentName?: boolean;
}

export function FeaturedMatchCard({ match, hideOpponentName = false }: FeaturedMatchCardProps) {
  const heroInfo = getHeroByName(match.heroPlayed);
  const oppInfo = getHeroByName(match.opponentHero);
  const isWin = match.result === MatchResult.Win;
  const isDraw = match.result === MatchResult.Draw;
  const eventName = splitNotes(match.notes).event;

  return (
    <div className="spotlight-card spotlight-streak bg-fab-surface border border-fab-border rounded-lg px-3 py-2 relative overflow-hidden h-full min-h-[88px]">
      <img src="/assets/cards/bg-rivalry.webp" alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.15] pointer-events-none" />
      <div className={`absolute left-0 top-0 bottom-0 w-0.5 ${isWin ? "bg-fab-win" : isDraw ? "bg-fab-draw" : "bg-fab-loss"}`} />
      <div className="relative ml-1">
        <p className="text-[10px] text-orange-400/70 uppercase tracking-wider font-medium mb-1">Match</p>
        <div className="flex items-center gap-1.5">
          <span className={`text-sm font-black ${isWin ? "text-fab-win" : isDraw ? "text-fab-draw" : "text-fab-loss"}`}>
            {match.result === MatchResult.Win ? "W" : match.result === MatchResult.Loss ? "L" : "D"}
          </span>
          <HeroImg name={match.heroPlayed} size="sm" />
          <span className="text-[11px] text-fab-dim">vs</span>
          <HeroImg name={match.opponentHero} size="sm" />
          <span className="text-xs text-fab-text truncate">{(!hideOpponentName && match.opponentName) || match.opponentHero}</span>
        </div>
        <p className="text-[11px] text-fab-dim truncate mt-1">
          {eventName && <>{eventName} · </>}
          {localDate(match.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </p>
      </div>
    </div>
  );
}
