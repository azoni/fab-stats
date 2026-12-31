"use client";

import { SegmentedBar } from "@/components/charts/SegmentedBar";
import { WinRateRing } from "@/components/charts/WinRateRing";

interface SummaryStripProps {
  winRate: number;
  wins: number;
  losses: number;
  draws: number;
  byes?: number;
  /** Up to two short facts at the right edge, for example "25 events" */
  facts?: string[];
  className?: string;
}

/** Win rate and record of the matches below, in one line. */
export function SummaryStrip({ winRate, wins, losses, draws, byes = 0, facts = [], className = "" }: SummaryStripProps) {
  return (
    <div
      className={`flex items-center gap-3 rounded-lg border border-fab-border/50 bg-fab-surface/50 px-3 py-3 ${className}`}
    >
      <WinRateRing
        value={winRate}
        size={44}
        strokeWidth={4}
        {...(wins + losses + draws === 0 && { label: "–", color: "var(--color-fab-muted)" })}
      />
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
          <span className="text-fab-win">{wins}W</span>
          <span className="text-fab-dim">&middot;</span>
          <span className="text-fab-loss">{losses}L</span>
          {draws > 0 && (
            <>
              <span className="text-fab-dim">&middot;</span>
              <span className="text-fab-draw">{draws}D</span>
            </>
          )}
          {byes > 0 && (
            <span className="text-xs font-normal text-fab-muted">
              + {byes} bye{byes !== 1 ? "s" : ""}
            </span>
          )}
        </div>
        <SegmentedBar
          segments={[
            { value: wins, color: "var(--color-fab-win)" },
            { value: draws, color: "var(--color-fab-draw)" },
            { value: losses, color: "var(--color-fab-loss)" },
          ]}
          height="md"
        />
      </div>
      {facts.length > 0 && (
        <div className="max-w-[45%] shrink-0 space-y-1 text-right text-xs text-fab-muted">
          {facts.map((fact) => (
            <p key={fact} className="truncate">
              {fact}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
