import { useState, useEffect } from "react";
import { collection, getCountFromServer, getAggregateFromServer, sum } from "firebase/firestore";
import { db } from "@/lib/firebase";

const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

/** Shows the count from the last visit, and gets a new one once it's 30 minutes old. */
function loadCount(key: string, show: (count: number) => void, fetchCount: () => Promise<number>) {
  let cached: { count: number; ts: number } | null = null;
  try {
    cached = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {}
  if (cached) show(cached.count ?? 0);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return;
  fetchCount()
    .then((count) => {
      show(count);
      localStorage.setItem(key, JSON.stringify({ count, ts: Date.now() }));
    })
    .catch(() => {});
}

export function useCommunityStats() {
  // 0 on the first render, never the stored count: the page's HTML was built
  // without it, and React throws that HTML away when the two differ.
  const [userCount, setUserCount] = useState(0);
  const [matchCount, setMatchCount] = useState(0);

  useEffect(() => {
    loadCount("fab_user_count", setUserCount, async () => (await getCountFromServer(collection(db, "usernames"))).data().count);
    loadCount("fab_match_count", setMatchCount, async () =>
      (await getAggregateFromServer(collection(db, "leaderboard"), { total: sum("totalMatches") })).data().total,
    );
  }, []);

  return { userCount, matchCount };
}
