"use client";

import { useState } from "react";
import { getHeroByName, getHeroPortraitUrl } from "@/lib/heroes";
import { cdnImageUrl, nextHeroPicture } from "@/lib/image-cdn";
import { CountUp } from "@/components/games/fx";

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className || "w-6 h-6"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className || "w-4 h-4"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg className={className || "w-4 h-4"} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

interface FaBdokuCellProps {
  heroName: string | null;
  correct: boolean;
  locked: boolean;
  /** "Guardian and Young" */
  label: string;
  /** The game is over: pressing the cell shows what fits there */
  finished: boolean;
  onClick: () => void;
  /** Uniqueness percentage (0–100) shown after game completion */
  pct?: number;
  /** Highlight ring for recap cell selection */
  selected?: boolean;
  /** True only for the cell filled by the LATEST pick (placement pop/shake).
   *  Must be gated by the caller — filled cells remount on reload too. */
  justPlaced?: boolean;
  /** Stagger for the post-game uniqueness reveal cascade. */
  revealDelayMs?: number;
}

function getPctColor(pct: number): string {
  if (pct <= 5) return "text-fab-gold";     // very unique
  if (pct <= 15) return "text-emerald-400"; // unique
  if (pct <= 30) return "text-sky-400";     // uncommon
  if (pct <= 50) return "text-fab-muted";   // common
  return "text-fab-dim";                     // very common
}

export function FaBdokuCell({
  heroName,
  correct,
  label,
  finished,
  onClick,
  pct,
  selected,
  justPlaced = false,
  revealDelayMs = 0,
}: FaBdokuCellProps) {
  const hero = heroName ? getHeroByName(heroName) : null;
  const [imgError, setImgError] = useState(false);
  const showImg = hero?.imageUrl && !imgError;

  // Empty cell
  if (!heroName) {
    return (
      <button
        onClick={onClick}
        aria-label={finished ? `What fits ${label}?` : `Choose a hero: ${label}`}
        className={`relative aspect-square bg-fab-surface border rounded-lg flex items-center justify-center transition-all hover:border-fab-gold/50 hover:bg-fab-surface-hover group ${
          selected ? "border-fab-gold ring-2 ring-fab-gold/50" : "border-fab-border"
        }`}
      >
        {finished ? (
          <span className="text-xl font-bold text-fab-dim group-hover:text-fab-gold transition-colors">?</span>
        ) : (
          <PlusIcon className="w-5 h-5 sm:w-6 sm:h-6 text-fab-dim group-hover:text-fab-gold transition-colors" />
        )}
      </button>
    );
  }

  // Filled cell
  const borderColor = selected
    ? "border-fab-gold ring-2 ring-fab-gold/50"
    : correct
    ? "border-fab-win ring-1 ring-fab-win/30"
    : "border-fab-loss ring-1 ring-fab-loss/30";

  const shortName = heroName.split(",")[0];

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${shortName}. ${finished ? "What else fits" : "Replace it:"} ${label}${finished ? "?" : ""}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault(); // or the space bar scrolls the page
        onClick();
      }}
      className={`relative aspect-square rounded-lg overflow-hidden border-2 ${borderColor} transition-all cursor-pointer hover:brightness-110 hover:ring-2 hover:ring-fab-gold/40 ${justPlaced ? (correct ? "game-pop" : "game-shake") : ""}`}
    >
      {showImg ? (
        <img
          src={cdnImageUrl(getHeroPortraitUrl(heroName) || hero.imageUrl, { w: 240, q: 72 })}
          alt={heroName}
          className="w-full h-full object-cover object-top"
          onError={(e) => {
            // Nothing left to try: show the name instead.
            if (!nextHeroPicture(e.currentTarget, getHeroPortraitUrl(heroName), hero.imageUrl)) setImgError(true);
          }}
        />
      ) : (
        <div className="w-full h-full bg-fab-surface flex items-center justify-center p-1">
          <span className="text-[10px] sm:text-xs text-fab-muted text-center leading-tight font-medium">
            {shortName}
          </span>
        </div>
      )}
      {/* Status badge */}
      <div
        className={`absolute top-0.5 right-0.5 sm:top-1 sm:right-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full flex items-center justify-center ${
          correct ? "bg-fab-win/90" : "bg-fab-loss/90"
        }`}
      >
        {correct ? (
          <CheckIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" />
        ) : (
          <XIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" />
        )}
      </div>
      {/* Uniqueness % center overlay — the game's signature payoff, revealed as a
          staggered cascade. Gold pct<=5 cells flip in, then pulse (the combined
          class exists because stacking two animation classes lets the later
          stylesheet rule swallow the first). */}
      {pct !== undefined && (
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/70 ${
            pct <= 5 ? "game-flip-in-gold" : "game-flip-in"
          }`}
          style={
            pct <= 5
              ? ({ ["--fx-delay" as string]: `${revealDelayMs}ms` } as React.CSSProperties)
              : { animationDelay: `${revealDelayMs}ms` }
          }
        >
          <span
            className={`text-xl sm:text-2xl font-black ${getPctColor(pct)}`}
            style={{ textShadow: "0 0 8px rgba(0,0,0,0.9), 0 2px 4px rgba(0,0,0,0.8)" }}
          >
            <CountUp value={pct} suffix="%" duration={600 + revealDelayMs} />
          </span>
        </div>
      )}
      {/* Hero name overlay */}
      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-1 pb-0.5 pt-2 sm:px-1.5 sm:pb-1 sm:pt-3">
        <p className="text-[8px] sm:text-[9px] font-bold text-white leading-tight truncate">
          {shortName}
        </p>
      </div>
    </div>
  );
}
