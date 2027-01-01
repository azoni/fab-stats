"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronDown } from "lucide-react";
import { useGameDay } from "@/components/games/GameDay";
import { GameIcon } from "@/components/games/GameIcon";
import { useToday } from "@/hooks/useToday";
import { VISIBLE_GAMES } from "@/lib/games";
import { dayName } from "@/lib/games/date";
import { completedOn } from "@/lib/games/saved";
import { SoundToggle } from "./fx/SoundToggle";

const ITEM =
  "flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-fab-muted transition-colors hover:bg-fab-surface hover:text-fab-text";

/** Above every game. `current` is the slug of the game on the page. */
export function GameNav({ current }: { current: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const today = useToday();
  const { day, isOver, toToday } = useGameDay();

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <Link href="/games" className={`-ml-2.5 ${ITEM}`}>
          <ArrowLeft className="h-4 w-4" />
          All games
        </Link>

        <div ref={menu} className="relative ml-auto">
          <button onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className={ITEM}>
            Switch game
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
          </button>
          {isOpen && (
            <ul className="absolute right-0 top-full z-50 mt-1 w-56 rounded-lg border border-fab-border bg-fab-surface p-1.5 shadow-xl">
              {VISIBLE_GAMES.map((game) => (
                <li key={game.slug}>
                  <Link
                    href={game.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={game.slug === current ? "page" : undefined}
                    className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors ${
                      game.slug === current
                        ? "bg-fab-gold/10 text-fab-gold"
                        : "text-fab-text hover:bg-fab-surface-hover"
                    }`}
                  >
                    <GameIcon game={game} className={`h-4 w-4 ${game.color}`} />
                    {game.label}
                    {completedOn(game.slug, today) && (
                      <CheckCircle2 className="ml-auto h-4 w-4 text-fab-win" aria-label="done today" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <SoundToggle className="shrink-0" />
      </div>

      {/* Once it's finished, GameOver leads on to the new one */}
      {isOver && !completedOn(current, day) && (
        <p className="mb-3 rounded-lg border border-fab-gold/25 bg-fab-gold/10 px-3 py-2 text-sm text-fab-text">
          This is the puzzle of {dayName(day)}, and there is a new one.{" "}
          <button onClick={toToday} className="font-semibold text-fab-gold transition-colors hover:text-fab-gold-light">
            Play the new one
          </button>
        </p>
      )}
    </>
  );
}
