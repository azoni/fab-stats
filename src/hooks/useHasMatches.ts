"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { hasAnyMatch } from "@/lib/firestore-storage";
import { getStoredMatches, subscribeToMatches } from "@/lib/match-store";
import { getAllMatches } from "@/lib/storage";

/**
 * Whether the player has any match here. Null until that's known, and if it can't be found out.
 * For pages that show newcomers something else: it costs one read, the whole list (useMatches)
 * one per match.
 */
export function useHasMatches(): boolean | null {
  const { user, isGuest } = useAuth();
  const uid = user?.uid;
  const [has, setHas] = useState(() => alreadyKnown(uid, isGuest));

  useEffect(() => {
    let lastLook = 0;
    const look = async () => {
      const thisLook = ++lastLook;
      const answer = alreadyKnown(uid, isGuest) ?? (await hasAnyMatch(uid!).catch(() => null));
      if (thisLook === lastLook) setHas(answer);
    };
    void look();
    const unsubscribe = subscribeToMatches(() => void look());
    return () => {
      lastLook = -1;
      unsubscribe();
    };
  }, [uid, isGuest]);

  return has;
}

function alreadyKnown(uid: string | undefined, isGuest: boolean): boolean | null {
  if (!uid) return isGuest && getAllMatches().length > 0;
  const matches = getStoredMatches(uid);
  return matches && matches.length > 0;
}
