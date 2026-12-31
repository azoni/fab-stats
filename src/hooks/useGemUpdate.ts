"use client";
import { useCallback, useSyncExternalStore } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { troubleIn } from "@/lib/gem-extension";
import { getGemState, keepForGem, NOTHING, subscribeToGem } from "@/lib/gem-update-state";

/** Who gets the updates: the signed-in player once their profile is there, or the guest. */
export function useGemPlayer(): string | null {
  const { user, profile, isGuest } = useAuth();
  if (user) return profile ? user.uid : null;
  return isGuest ? "guest" : null;
}

/** The updates from GEM: how they stand, and what the player can do about them. */
export function useGemUpdate() {
  const { user, profile } = useAuth();
  const who = useGemPlayer();
  const state = useSyncExternalStore(subscribeToGem, getGemState, () => NOTHING);

  const look = useCallback(async () => {
    if (!who) return null;
    try {
      const { lookAtGem } = await import("@/lib/gem-update");
      return await lookAtGem({ user, profile });
    } catch (e) {
      // Not even our own code came through
      keepForGem(who, (memory) => ({ ...memory, triedAt: Date.now(), ...troubleIn(e) }));
      return null;
    }
  }, [who, user, profile]);

  /** `anew`: the player has no matches here and wants all of them, also what they once deleted. */
  const setOn = useCallback(
    (on: boolean, { anew = false } = {}) => {
      if (!who) return;
      // Turned on again later, it starts from what is here then
      const start = { on, anew: anew ? new Date().toISOString() : undefined };
      keepForGem(who, (memory) => ({ ...memory, ...start, lastRead: undefined, waiting: undefined }));
      if (on) void look();
    },
    [who, look],
  );

  const putNewsAway = useCallback(() => {
    if (who) keepForGem(who, (memory) => ({ ...memory, news: undefined }));
  }, [who]);

  /** The player knows about the events that wait for them. */
  const stopWaiting = useCallback(() => {
    if (who) keepForGem(who, (memory) => ({ ...memory, waiting: undefined }));
  }, [who]);

  return { ...state, look, setOn, putNewsAway, stopWaiting };
}
