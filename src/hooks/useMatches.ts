"use client";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  getMatchesByUserId,
  addMatchFirestore,
  batchUpdateMatchesFirestore,
} from "@/lib/firestore-storage";
import {
  getAllMatches,
  addMatch as storageAddMatch,
  updateMatches as storageUpdateMatches,
  deleteMatch as storageDeleteMatch,
} from "@/lib/storage";
import type { MatchRecord, MatchUpdates } from "@/types";
import { forgetMatches, getStoredMatches, loadMatches, storeMatches, subscribeToMatches } from "@/lib/match-store";
import { softDeleteMatches, type DeleteOrigin } from "@/lib/match-recycle-bin";
import { removeLeaderboardEntry, updateLeaderboardEntry } from "@/lib/leaderboard";
import { propagateHeroToOpponents } from "@/lib/match-linking";
import { recountEditedMatches, updateCommunityHeroMatchups } from "@/lib/hero-matchups";
import { setPlacementHeroes } from "@/lib/feed";
import { computeEventStats } from "@/lib/stats";

/** Nothing on the leaderboard is worked out from these. (It keeps a share of matches with an
 *  opponent hero, but those are often filled in one by one; the dashboard brings it up to date.) */
const OFF_LEADERBOARD = new Set(["opponentHero", "matchNotes", "heroSuggestionSent", "editedAt", "day2", "decklistUrl"]);

/** Guests have their matches in the browser's storage. "Forgetting" them after a change tells
 *  every component that shows them to read them again. */
const GUEST = "guest";

/**
 * The player's own matches, and the only way pages change them: besides saving, every
 * change brings the community matchups, the opponent's record, the leaderboard and the
 * posts about finishes along.
 * Nobody waits for those, and a change stays saved when one of them fails.
 */
export function useMatches() {
  const { user, profile, isGuest } = useAuth();
  const uid = user?.uid;
  const [matches, setMatches] = useState<MatchRecord[]>(() => getStoredMatches(uid) ?? []);
  const [isLoaded, setIsLoaded] = useState(() => getStoredMatches(uid) !== null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isGuest || !uid) {
      const show = () => setMatches(isGuest ? getAllMatches() : []);
      show();
      setIsLoaded(true);
      return isGuest ? subscribeToMatches(show) : undefined;
    }
    let shown = false;
    let left = false;
    const show = () => {
      const stored = getStoredMatches(uid);
      if (stored) {
        shown = true;
        setMatches(stored);
        setIsLoaded(true);
        setError(null);
        return;
      }
      // A list that is only out of date stays on screen until the new one is there
      if (!shown) setIsLoaded(false);
      loadMatches(uid, getMatchesByUserId).catch((e) => {
        console.error("Failed to load matches:", e);
        if (left) return;
        setError(e instanceof Error ? e.message : "Failed to load matches");
        setIsLoaded(true);
      });
    };
    show();
    const unsubscribe = subscribeToMatches(show);
    return () => {
      left = true;
      unsubscribe();
    };
  }, [uid, isGuest]);

  /** Runs a change. If it fails, the caller hears about it too. */
  const attempt = useCallback(async (change: () => Promise<void>) => {
    try {
      setError(null);
      await change();
    } catch (e) {
      console.error("Couldn't change the matches:", e);
      setError(e instanceof Error ? e.message : "Couldn't save the change");
      throw e;
    }
  }, []);

  /** The list after a change that is saved already. */
  const keep = useCallback(
    (owner: string, list: MatchRecord[], onLeaderboard = true) => {
      storeMatches(owner, list);
      if (list.length === 0) removeLeaderboardEntry(owner).catch(() => {});
      else if (profile && onLeaderboard) updateLeaderboardEntry(profile, list).catch(() => {});
    },
    [profile]
  );

  const addMatch = useCallback(
    (match: Omit<MatchRecord, "id" | "createdAt">) =>
      attempt(async () => {
        if (isGuest) {
          storageAddMatch(match);
          forgetMatches(GUEST);
          return;
        }
        if (!uid) return;
        const saved = await addMatchFirestore(uid, match);
        const list = getStoredMatches(uid);
        // Logged while the list was still loading: that has to start over, or it lacks this one
        if (list) keep(uid, [saved, ...list]);
        else forgetMatches(uid);
        updateCommunityHeroMatchups(uid, [saved]).catch(() => {});
      }),
    [uid, isGuest, attempt, keep]
  );

  /** The same change for one or more matches. A field set to undefined is removed. */
  const updateMatches = useCallback(
    (ids: string[], updates: MatchUpdates) =>
      attempt(async () => {
        if (isGuest) {
          storageUpdateMatches(ids, updates);
          forgetMatches(GUEST);
          return;
        }
        if (!uid) return;
        // The list may just have been forgotten (an import, a hero from an opponent). The
        // numbers below need the matches as they were, so read it before changing them.
        if (!getStoredMatches(uid)) await loadMatches(uid, getMatchesByUserId).catch(() => {});
        const known = getStoredMatches(uid) ?? [];
        await batchUpdateMatchesFirestore(uid, ids, updates);
        const list = getStoredMatches(uid);
        const edited = new Set(ids);
        const before = (list ?? known).filter((m) => edited.has(m.id));
        const after = (list ?? known).map((m) => (edited.has(m.id) ? { ...m, ...updates } : m));
        if (list) keep(uid, after, Object.keys(updates).some((field) => !OFF_LEADERBOARD.has(field)));
        else forgetMatches(uid);
        recountEditedMatches(uid, before, after.filter((m) => edited.has(m.id))).catch(() => {});
        const hero = updates.heroPlayed;
        if (hero) {
          propagateHeroToOpponents(uid, before, hero).catch(() => {});
          const events = computeEventStats(after).filter((e) => e.matches.some((m) => edited.has(m.id)));
          setPlacementHeroes(uid, events).catch(() => {});
        }
      }),
    [uid, isGuest, attempt, keep]
  );

  /** Deleted matches stay in the recycle bin for a while. */
  const deleteMatches = useCallback(
    (ids: string[], origin: DeleteOrigin = "event-delete") =>
      attempt(async () => {
        if (isGuest) {
          for (const id of ids) storageDeleteMatch(id);
          forgetMatches(GUEST);
          return;
        }
        if (!uid) return;
        await softDeleteMatches(uid, ids, origin);
        const list = getStoredMatches(uid);
        if (list) keep(uid, list.filter((m) => !ids.includes(m.id)));
        else forgetMatches(uid);
      }),
    [uid, isGuest, attempt, keep]
  );

  const updateMatch = useCallback((id: string, updates: MatchUpdates) => updateMatches([id], updates), [updateMatches]);
  const deleteMatch = useCallback((id: string) => deleteMatches([id], "single-delete"), [deleteMatches]);

  const refreshMatches = useCallback(
    () =>
      attempt(async () => {
        if (isGuest) forgetMatches(GUEST);
        else if (uid) await loadMatches(uid, getMatchesByUserId);
      }),
    [uid, isGuest, attempt]
  );

  return { matches, isLoaded, error, addMatch, updateMatch, updateMatches, deleteMatch, deleteMatches, refreshMatches };
}
