import { useState, useEffect } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const KEY = "fab_community_totals";

interface Totals {
  players: number;
  matches: number;
  /** Matches added in the last 7 days, whenever they were played. */
  addedThisWeek?: number;
}

/** Shows the numbers from the last visit, then the current ones. */
async function loadTotals(show: (totals: Totals) => void) {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Totals | null;
    if (stored) show(stored);
    const data = (await getDoc(doc(db, "community", "_totals"))).data() as Totals | undefined;
    if (!data) return;
    const current = { players: data.players, matches: data.matches, addedThisWeek: data.addedThisWeek ?? 0 };
    show(current);
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
}

/** Players and matches on the site, from the document the leaderboard compactor writes every half hour. */
export function useCommunityStats() {
  // 0 on the first render, never the stored numbers: the page's HTML was built
  // without them, and React throws that HTML away when the two differ.
  const [totals, setTotals] = useState<Totals>({ players: 0, matches: 0 });

  useEffect(() => {
    loadTotals(setTotals);
  }, []);

  return { userCount: totals.players, matchCount: totals.matches, addedThisWeek: totals.addedThisWeek ?? 0 };
}
