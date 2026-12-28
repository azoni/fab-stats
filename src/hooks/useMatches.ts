"use client";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  getMatchesByUserId,
  addMatchFirestore,
  updateMatchFirestore,
  deleteMatchFirestore,
  batchUpdateMatchesFirestore,
  batchDeleteMatchesFirestore,
} from "@/lib/firestore-storage";
import {
  getAllMatches,
  addMatch as storageAddMatch,
  updateMatch as storageUpdateMatch,
  deleteMatch as storageDeleteMatch,
} from "@/lib/storage";
import type { MatchRecord, GameFormat } from "@/types";
import { softDeleteMatches } from "@/lib/match-recycle-bin";

// Module-level cache shared across all hook instances
let cachedMatches: MatchRecord[] | null = null;
let cachedForUid: string | null = null;
let fetchPromise: Promise<MatchRecord[]> | null = null;

function updateCache(uid: string, matches: MatchRecord[]) {
  cachedMatches = matches;
  cachedForUid = uid;
}

export function useMatches() {
  const { user, isGuest } = useAuth();
  const [matches, setMatches] = useState<MatchRecord[]>(
    () => (user && cachedForUid === user.uid && cachedMatches) ? cachedMatches : []
  );
  const [isLoaded, setIsLoaded] = useState(
    () => (user && cachedForUid === user.uid && cachedMatches != null)
  );
  const [error, setError] = useState<string | null>(null);

  // One-time Firestore fetch for authenticated users (with shared cache)
  useEffect(() => {
    if (isGuest || !user) {
      if (!isGuest) {
        setMatches([]);
        setIsLoaded(true);
      }
      return;
    }

    // Serve from cache if available for this user
    if (cachedForUid === user.uid && cachedMatches) {
      setMatches(cachedMatches);
      setIsLoaded(true);
      return;
    }

    // Deduplicate concurrent fetches
    if (!fetchPromise || cachedForUid !== user.uid) {
      fetchPromise = getMatchesByUserId(user.uid);
    }

    setIsLoaded(false);
    fetchPromise
      .then((data) => {
        updateCache(user.uid, data);
        fetchPromise = null;
        setMatches(data);
        setIsLoaded(true);
      })
      .catch((e) => {
        console.error("Failed to load matches:", e);
        fetchPromise = null;
        setError(e instanceof Error ? e.message : "Failed to load matches");
        setIsLoaded(true);
      });
  }, [user, isGuest]);

  // localStorage read for guest users
  useEffect(() => {
    if (!isGuest) return;
    setMatches(getAllMatches());
    setIsLoaded(true);
  }, [isGuest]);

  const addMatch = useCallback(
    async (match: Omit<MatchRecord, "id" | "createdAt">) => {
      if (isGuest) {
        storageAddMatch(match);
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        const saved = await addMatchFirestore(user.uid, match);
        // Logged while the list was still loading: wait for it, or this one match would pass for the whole list
        await fetchPromise?.catch(() => {});
        if (cachedForUid !== user.uid || !cachedMatches) return;
        const updated = [saved, ...cachedMatches.filter((m) => m.id !== saved.id)];
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to save match";
        console.error("addMatch failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const deleteMatch = useCallback(
    async (id: string) => {
      if (isGuest) {
        storageDeleteMatch(id);
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        const match = (cachedMatches || []).find((m) => m.id === id);
        if (match) {
          // Soft delete: bin copy first, then live delete + community decrement.
          await softDeleteMatches(user.uid, [match], "single-delete");
        } else {
          // Not in cache (shouldn't happen) — fall back to a hard delete.
          await deleteMatchFirestore(user.uid, id);
        }
        const updated = (cachedMatches || []).filter((m) => m.id !== id);
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to delete match";
        console.error("deleteMatch failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const updateMatch = useCallback(
    async (id: string, updates: Partial<Omit<MatchRecord, "id" | "createdAt">>) => {
      if (isGuest) {
        storageUpdateMatch(id, updates);
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await updateMatchFirestore(user.uid, id, updates);
        const updated = (cachedMatches || []).map((m) => (m.id === id ? { ...m, ...updates } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update match";
        console.error("updateMatch failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchUpdateHero = useCallback(
    async (matchIds: string[], heroPlayed: string) => {
      if (isGuest) {
        for (const id of matchIds) {
          storageUpdateMatch(id, { heroPlayed });
        }
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await batchUpdateMatchesFirestore(user.uid, matchIds, { heroPlayed });
        const idSet = new Set(matchIds);
        const updated = (cachedMatches || []).map((m) => (idSet.has(m.id) ? { ...m, heroPlayed } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update hero";
        console.error("batchUpdateHero failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchUpdateFormat = useCallback(
    async (matchIds: string[], format: GameFormat) => {
      if (isGuest) {
        for (const id of matchIds) {
          storageUpdateMatch(id, { format });
        }
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await batchUpdateMatchesFirestore(user.uid, matchIds, { format });
        const idSet = new Set(matchIds);
        const updated = (cachedMatches || []).map((m) => (idSet.has(m.id) ? { ...m, format } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update format";
        console.error("batchUpdateFormat failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchUpdateEventType = useCallback(
    async (matchIds: string[], eventTypeOverride: string) => {
      if (isGuest) {
        for (const id of matchIds) {
          storageUpdateMatch(id, { eventTypeOverride: eventTypeOverride || undefined });
        }
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await batchUpdateMatchesFirestore(user.uid, matchIds, { eventTypeOverride: eventTypeOverride || undefined });
        const idSet = new Set(matchIds);
        const updated = (cachedMatches || []).map((m) => (idSet.has(m.id) ? { ...m, eventTypeOverride: eventTypeOverride || undefined } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update event type";
        console.error("batchUpdateEventType failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchUpdateDay2 = useCallback(
    async (matchIds: string[], day2: boolean) => {
      // `false` → undefined so batchUpdateMatchesFirestore clears the field
      // (deleteField), keeping day-1 matches clean.
      const value = day2 ? true : undefined;
      if (isGuest) {
        for (const id of matchIds) storageUpdateMatch(id, { day2: value });
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await batchUpdateMatchesFirestore(user.uid, matchIds, { day2: value });
        const idSet = new Set(matchIds);
        const updated = (cachedMatches || []).map((m) => (idSet.has(m.id) ? { ...m, day2: value } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update Day 2";
        console.error("batchUpdateDay2 failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchUpdateDecklist = useCallback(
    async (matchIds: string[], decklistUrl: string | null) => {
      // null/"" → undefined so batchUpdateMatchesFirestore clears the field.
      const value = decklistUrl || undefined;
      if (isGuest) {
        for (const id of matchIds) storageUpdateMatch(id, { decklistUrl: value });
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        await batchUpdateMatchesFirestore(user.uid, matchIds, { decklistUrl: value });
        const idSet = new Set(matchIds);
        const updated = (cachedMatches || []).map((m) => (idSet.has(m.id) ? { ...m, decklistUrl: value } : m));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to update decklist link";
        console.error("batchUpdateDecklist failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const batchDeleteMatches = useCallback(
    async (matchIds: string[]) => {
      if (isGuest) {
        for (const id of matchIds) storageDeleteMatch(id);
        setMatches(getAllMatches());
        return;
      }
      if (!user) return;
      try {
        setError(null);
        const idSet = new Set(matchIds);
        const deletedMatches = (cachedMatches || []).filter((m) => idSet.has(m.id));
        if (deletedMatches.length > 0) {
          // Soft delete: bin copies first, then live deletes + community decrement.
          await softDeleteMatches(user.uid, deletedMatches, "event-delete");
        }
        // Any ids missing from the cache (shouldn't happen) still get removed.
        const uncached = matchIds.filter((id) => !deletedMatches.some((m) => m.id === id));
        if (uncached.length > 0) {
          await batchDeleteMatchesFirestore(user.uid, uncached);
        }
        const updated = (cachedMatches || []).filter((m) => !idSet.has(m.id));
        updateCache(user.uid, updated);
        setMatches(updated);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Failed to delete matches";
        console.error("batchDeleteMatches failed:", e);
        setError(msg);
        throw e;
      }
    },
    [user, isGuest]
  );

  const refreshMatches = useCallback(async () => {
    if (isGuest) {
      setMatches(getAllMatches());
      return;
    }
    if (!user) return;
    try {
      const data = await getMatchesByUserId(user.uid);
      updateCache(user.uid, data);
      setMatches(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load matches");
      throw e;
    }
  }, [user, isGuest]);

  const clearError = useCallback(() => setError(null), []);

  return { matches, isLoaded, error, clearError, addMatch, deleteMatch, updateMatch, batchUpdateHero, batchUpdateFormat, batchUpdateEventType, batchUpdateDay2, batchUpdateDecklist, batchDeleteMatches, refreshMatches };
}
