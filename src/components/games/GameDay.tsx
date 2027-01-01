"use client";

import { createContext, Fragment, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useToday } from "@/hooks/useToday";
import { getTodayDateStr } from "@/lib/games/date";
import { completedOn, isUnderWay } from "@/lib/games/saved";

interface Shown {
  /** The day whose puzzle is on the page */
  day: string;
  /** The games that were finished already when the page opened with it */
  finishedBefore: string[];
}

const GameDayContext = createContext<(Shown & { toToday: () => void }) | null>(null);

const show = (slugs: string[], day: string): Shown => ({
  day,
  finishedBefore: slugs.filter((slug) => completedOn(slug, day)),
});

/**
 * Around a game's page: remembers which day's puzzle it shows. At midnight UTC, in the middle of the
 * afternoon in America, there is a new one, and nobody's puzzle may change under their hands.
 */
export function GameDay({ slugs, children }: { slugs: string[]; children: ReactNode }) {
  const [shown, setShown] = useState(() => show(slugs, getTodayDateStr()));

  // Who comes back to an open page the next day gets the new puzzle, unless the old one is half done
  useEffect(() => {
    const onReturn = () => {
      const today = getTodayDateStr();
      if (document.hidden || today === shown.day || slugs.some((slug) => isUnderWay(slug, shown.day))) return;
      setShown(show(slugs, today));
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [slugs, shown]);

  const value = useMemo(() => ({ ...shown, toToday: () => setShown(show(slugs, getTodayDateStr())) }), [slugs, shown]);
  return (
    <GameDayContext.Provider value={value}>
      {/* A new day starts the page anew */}
      <Fragment key={shown.day}>{children}</Fragment>
    </GameDayContext.Provider>
  );
}

/** The day that a game has to ask for its puzzle and save its result under. */
export function useGameDay() {
  const today = useToday();
  const shown = useContext(GameDayContext) ?? { day: today, finishedBefore: [], toToday: () => {} };
  return { ...shown, isOver: shown.day !== today };
}
