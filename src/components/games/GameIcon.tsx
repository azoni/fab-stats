import type { GameEntry } from "@/lib/games";

export function GameIcon({ game, className = "h-4 w-4" }: { game: GameEntry; className?: string }) {
  return (
    <svg
      className={`shrink-0 ${className}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.6}
      aria-hidden
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={game.iconPath} />
    </svg>
  );
}
