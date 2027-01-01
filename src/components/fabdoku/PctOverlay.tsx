import type { CSSProperties } from "react";
import { CountUp } from "@/components/games/fx";

/** The pictures of the cells are dark in every theme, so these colors belong to none of them. */
function colorOf(pct: number): string {
  if (pct <= 5) return "text-[#f0bd55]"; // very unique
  if (pct <= 15) return "text-emerald-400"; // unique
  if (pct <= 30) return "text-sky-400"; // uncommon
  if (pct <= 50) return "text-stone-300"; // common
  return "text-stone-400"; // very common
}

/**
 * How many others put the same into this cell: the game's signature payoff, revealed as a staggered
 * cascade. Gold cells flip in, then pulse (the combined class exists because stacking two animation
 * classes lets the later stylesheet rule swallow the first). The name stands below it.
 */
export function PctOverlay({ pct, delayMs }: { pct: number; delayMs: number }) {
  const isGold = pct <= 5;
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center bg-black/70 pb-4 ${
        isGold ? "game-flip-in-gold" : "game-flip-in"
      }`}
      style={isGold ? ({ "--fx-delay": `${delayMs}ms` } as CSSProperties) : { animationDelay: `${delayMs}ms` }}
    >
      <span
        className={`text-xl font-black sm:text-2xl ${colorOf(pct)}`}
        style={{ textShadow: "0 0 8px rgba(0,0,0,0.9), 0 2px 4px rgba(0,0,0,0.8)" }}
      >
        <CountUp value={pct} suffix="%" duration={600 + delayMs} />
      </span>
    </div>
  );
}
