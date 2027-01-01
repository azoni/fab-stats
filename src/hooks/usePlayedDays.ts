"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToday } from "@/hooks/useToday";
import { mergeLocalDatesToServer } from "@/lib/games/activity";
import { playedDays, rememberDays } from "@/lib/games/streak";

const NONE: string[] = [];

/** All days on which the player finished a daily game: at once what this browser knows, then the server's too. */
export function usePlayedDays(): string[] {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const today = useToday();
  const here = useMemo(() => (today ? playedDays(uid) : NONE), [uid, today]);
  const [everywhere, setEverywhere] = useState<{ uid: string; days: string[] } | null>(null);

  useEffect(() => {
    if (!today) return;
    rememberDays(here, uid);
    if (!uid) return;
    let isCurrent = true;
    mergeLocalDatesToServer(uid).then((days) => {
      if (isCurrent) setEverywhere({ uid, days });
    });
    return () => {
      isCurrent = false;
    };
  }, [here, uid, today]);

  return everywhere && everywhere.uid === uid ? everywhere.days : here;
}
