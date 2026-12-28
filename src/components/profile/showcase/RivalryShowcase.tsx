"use client";
import { getHeroByName } from "@/lib/heroes";
import { HeroImg } from "@/components/heroes/HeroImg";
import type { OpponentStats } from "@/types";
import { MatchResult } from "@/types";

interface RivalryShowcaseProps {
  opponent: OpponentStats;
  hideOpponentName?: boolean;
}

export function RivalryShowcase({ opponent, hideOpponentName = false }: RivalryShowcaseProps) {
  const last10 = opponent.matches.slice(-10);
  const isWinning = opponent.winRate >= 50;

  return (
    <div className="spotlight-card spotlight-nemesis bg-fab-surface border border-fab-border rounded-lg px-3 py-2 relative overflow-hidden h-full min-h-[88px]">
      <img src="/assets/cards/bg-rivalry.webp" alt="" className="absolute inset-0 w-full h-full object-cover opacity-[0.15] pointer-events-none" />
      <div className="relative">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-red-400/70 font-bold uppercase tracking-wider shrink-0">Rivalry</span>
        <span className="text-sm font-bold text-fab-text truncate">{hideOpponentName ? "Opponent" : opponent.opponentName}</span>
      </div>
      <div className="flex items-center gap-2 mt-1">
        <span className={`text-sm font-bold ${isWinning ? "text-fab-win" : "text-fab-loss"}`}>
          {opponent.winRate.toFixed(0)}%
        </span>
        <span className="text-xs text-fab-muted">
          {opponent.wins}W-{opponent.losses}L{opponent.draws > 0 && `-${opponent.draws}D`}
        </span>
        <span className="text-xs text-fab-dim">{opponent.totalMatches}m</span>
      </div>
      <div className="flex items-center gap-1.5 mt-1">
        <div className="flex items-center gap-0.5">
          {last10.map((m, i) => (
            <div key={i} className={`w-1.5 h-1.5 rounded-full ${m.result === MatchResult.Win ? "bg-fab-win" : m.result === MatchResult.Loss ? "bg-fab-loss" : m.result === MatchResult.Draw ? "bg-fab-draw" : "bg-fab-dim"}`} />
          ))}
        </div>
        <div className="flex items-center gap-1 ml-auto">
          {opponent.heroesPlayed.slice(0, 2).map((h) => {
            const info = getHeroByName(h);
            return <HeroImg key={h} name={h} size="sm" />;
          })}
          {opponent.opponentHeroes.length > 0 && (
            <>
              <span className="text-[10px] text-fab-dim">vs</span>
              {opponent.opponentHeroes.slice(0, 2).map((h) => {
                const info = getHeroByName(h);
                return <HeroImg key={h} name={h} size="sm" />;
              })}
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
