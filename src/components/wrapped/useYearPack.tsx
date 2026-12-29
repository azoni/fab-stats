"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { MIN_WRAPPED_MATCHES, computeWrappedStats, countPlayed, isFirstYear, matchesOfYear } from "@/lib/wrapped";
import type { WrappedCard } from "@/lib/wrapped-cards";
import { noPack, packState, setPackState, usePackState } from "@/lib/wrapped-pack-state";
import type { MatchRecord } from "@/types";
import { LazyPack, preparePack } from "./LazyPack";
import { NewerMatchesHint } from "./NewerMatchesHint";

/** Later than this, a window that opens by itself is only in the way */
const PATIENCE_MS = 10_000;

/** The pack of one of the player's years: what is in it, whether it was opened on this device,
 *  and the window it opens in. */
export function useYearPack(matches: MatchRecord[], year: string | null, opensItself?: "once" | "until opened") {
  const { profile } = useAuth();
  const state = usePackState(year);
  const [shown, setShown] = useState<{ year: string; at?: WrappedCard["id"]; wasOpened: boolean } | null>(null);

  const yearMatches = useMemo(() => (year ? matchesOfYear(matches, year) : []), [matches, year]);
  const played = useMemo(() => countPlayed(yearMatches), [yearMatches]);
  const contents = useMemo(() => {
    if (!year || played < MIN_WRAPPED_MATCHES) return null;
    return {
      year,
      stats: computeWrappedStats(yearMatches),
      playerName: profile?.displayName,
      firstYear: isFirstYear(matches, year),
    };
  }, [year, played, yearMatches, matches, profile?.displayName]);

  /** The year whose pack was already in the window: it doesn't open by itself any more. */
  const done = useRef<string | null>(null);

  const show = useCallback(
    (at?: WrappedCard["id"]) => {
      if (!year) return;
      done.current = year;
      setShown({ year, at, wasOpened: packState(year) === "opened" });
    },
    [year],
  );

  // Everything is loaded first, so nobody looks at an empty window
  useEffect(() => {
    if (!opensItself || !year || done.current === year) return;
    if (!contents) return noPack(year);
    if (state === "opened" || (state === "seen" && opensItself === "once")) return;
    let current = true;
    const start = performance.now();
    preparePack(contents).then(
      () => {
        if (!current || document.querySelector('[role="dialog"]')) return;
        // Then it opens at the next visit
        if (performance.now() - start > PATIENCE_MS || document.activeElement?.matches("input, textarea")) return;
        done.current = year;
        setPackState(year, "seen");
        setShown({ year, wasOpened: false });
      },
      () => {
        // Didn't load. The button is still there.
      },
    );
    return () => {
      current = false;
    };
  }, [opensItself, year, contents, state]);

  /** For when somebody is about to open it. If it doesn't work, it's loaded then. */
  const prepare = useCallback(() => {
    if (contents) preparePack(contents).catch(() => {});
  }, [contents]);

  function close() {
    setShown(null);
    if (year && packState(year) !== "opened") setPackState(year, "seen");
  }

  return {
    contents,
    played,
    yearMatches,
    /** The page behind the window learns it when the window closes: its own drawing would hold up
     *  the wrapper as it tears. */
    opened: shown?.year === year ? shown.wasOpened : state === "opened",
    prepare,
    /** Opens the window: with the sealed pack, or straight at a card */
    show,
    window: contents && shown?.year === year && (
      <LazyPack
        {...contents}
        startAt={shown?.at}
        hint={<NewerMatchesHint matches={yearMatches} />}
        onOpen={() => setPackState(contents.year, "opened")}
        onClose={close}
      />
    ),
  };
}
