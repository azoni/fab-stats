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
  const { user, profile, refreshProfile } = useAuth();
  const who = useGemPlayer();
  const state = useSyncExternalStore(subscribeToGem, getGemState, () => NOTHING);

  const look = useCallback(async () => {
    if (!who) return null;
    try {
      const { lookAtGem } = await import("@/lib/gem-update");
      const count = await lookAtGem(user);
      // The first matches bring the player's GEM number to their profile
      if (count && profile && !profile.gemId) await refreshProfile().catch(() => {});
      return count;
    } catch (e) {
      // Not even our own code came through
      keepForGem(who, (memory) => ({ ...memory, triedAt: Date.now(), ...troubleIn(e) }));
      return null;
    }
  }, [who, user, profile, refreshProfile]);

  /** `anew`: the player has no matches here and wants all of them, also what they once deleted. */
  const setOn = useCallback(
    (on: boolean, { anew = false } = {}) => {
      if (!who) return;
      // Starting over, nothing from before counts. A guest's GEM number can be somebody else's.
      // Turned on again later, it goes by what is here then.
      keepForGem(who, (memory) =>
        anew ? { on, anew: new Date().toISOString() } : { ...memory, on, knownSince: undefined },
      );
      if (on) void look();
    },
    [who, look],
  );

  const putNewsAway = useCallback(() => {
    if (who) keepForGem(who, (memory) => ({ ...memory, news: undefined }));
  }, [who]);

  /** The request to sign in at GEM goes away. The line in the profile card still says it. */
  const signInLater = useCallback(() => {
    if (who) keepForGem(who, (memory) => ({ ...memory, signInLater: memory.checkedAt ?? 0 }));
  }, [who]);

  /** The player doesn't want the events that wait for them. */
  const stopWaiting = useCallback(() => {
    if (who) keepForGem(who, (memory) => ({ ...memory, waiting: undefined }));
  }, [who]);

  return { ...state, look, setOn, putNewsAway, signInLater, stopWaiting };
}
