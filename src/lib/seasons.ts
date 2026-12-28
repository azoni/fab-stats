import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Season } from "@/types";

const CACHE_KEY = "fab_seasons";
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

export async function getSeasons(): Promise<Season[]> {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { list, ts } = JSON.parse(cached);
      if (Date.now() - ts < CACHE_TTL) return list;
    }
  } catch {}

  try {
    const snap = await getDoc(doc(db, "admin", "seasons"));
    if (!snap.exists()) return [];
    const list = (snap.data().list || []) as Season[];
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ list, ts: Date.now() }));
    } catch {}
    return list;
  } catch {
    return [];
  }
}

export async function saveSeasons(list: Season[]): Promise<void> {
  await setDoc(doc(db, "admin", "seasons"), { list });
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ list, ts: Date.now() }));
  } catch {}
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
