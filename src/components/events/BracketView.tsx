"use client";
import { useMemo } from "react";
import { HeroImg } from "@/components/heroes/HeroImg";
import { MatchResult } from "@/types";
import type { MatchRecord } from "@/types";
import { cutStages, type CutStage } from "@/lib/placements";

interface BracketViewProps {
  matches: MatchRecord[];
  playerName?: string;
  hideOpponentNames?: boolean;
}

export function BracketView({ matches, playerName, hideOpponentNames = false }: BracketViewProps) {
  const rounds = useMemo(() => {
    const byStage = new Map<CutStage, MatchRecord[]>();
    for (const { match, stage } of cutStages(matches)) byStage.set(stage, [...(byStage.get(stage) ?? []), match]);
    return [...byStage];
  }, [matches]);

  if (rounds.length === 0) {
    return (
      <p className="text-xs text-fab-dim text-center py-3">No playoff matches found for this event.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <div className="flex gap-4 min-w-max py-2">
        {rounds.map(([round, played]) => (
          <div key={round} className="flex flex-col gap-2 min-w-[180px]">
            <h4 className="text-[10px] font-bold text-fab-dim uppercase tracking-wider text-center mb-1">
              {round}
            </h4>
            {played.map((match) => {
              const won = match.result === MatchResult.Win;
              return (
                <div
                  key={match.id}
                  className={`border rounded-lg overflow-hidden ${won ? "border-fab-win/30" : "border-fab-border"}`}
                >
                  {/* Player (you) */}
                  <div className={`flex items-center gap-2 px-3 py-1.5 ${won ? "bg-fab-win/5" : "bg-fab-surface"}`}>
                    <HeroImg name={match.heroPlayed} size="sm" />
                    <span className={`text-xs font-medium flex-1 truncate ${won ? "text-fab-win" : "text-fab-text"}`}>
                      {playerName || "You"}
                    </span>
                    <span className={`text-xs font-bold ${won ? "text-fab-win" : "text-fab-loss"}`}>
                      {won ? "W" : match.result === MatchResult.Draw ? "D" : "L"}
                    </span>
                  </div>
                  {/* Opponent */}
                  <div className={`flex items-center gap-2 px-3 py-1.5 border-t ${won ? "border-fab-win/10" : "border-fab-border/50"} bg-fab-bg/50`}>
                    <HeroImg name={match.opponentHero || "Unknown"} size="sm" />
                    <span className="text-xs text-fab-dim flex-1 truncate">
                      {hideOpponentNames ? "Opponent" : match.opponentName || "Unknown"}
                    </span>
                    <span className={`text-xs font-bold ${won ? "text-fab-loss" : "text-fab-win"}`}>
                      {won ? "L" : match.result === MatchResult.Draw ? "D" : "W"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
