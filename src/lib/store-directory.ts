import { collection, doc, getDoc, getDocs, query, where, limit as fLimit } from "firebase/firestore";
import { db, auth } from "./firebase";
import type { LeaderboardEntry } from "@/types";
import { isBlockedUser } from "./blocked-users";
import { slugifyStoreName, storeName } from "./venue-normalize";
import {
  getStoreAliases,
  buildAliasIndex,
  groupForSlug,
  type StoreAliasIndex,
} from "./store-aliases";

export { slugifyStoreName };

export interface StoreDirectoryEntry {
  slug: string;
  name: string;
  totalMatches: number;
  uniquePlayers: number;
}

/** Match a store name against a search query, tolerant of accents, spacing and
 *  punctuation: "On Play Games" finds "OnPlay Games" (both slugify to
 *  onplaygames), and "duende verde" finds a longer venue that contains it. */
export function storeNameMatchesQuery(name: string, query: string): boolean {
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const [n, q] = [plain(name), plain(query)];
  if (!q) return false;
  if (n.includes(q)) return true;
  const qSlug = slugifyStoreName(q);
  return qSlug.length >= 2 && slugifyStoreName(n).includes(qSlug);
}

/** Bounded Levenshtein — returns max+1 as soon as the distance exceeds `max`. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** Suggest a directory store whose slug is a near-match to a typed slug, to catch
 *  typos like "vudugaminng" → "vudugaming" before an organizer adds a phantom
 *  store. Returns null when the exact slug already exists or nothing is close. */
export function findNearMatchStore(
  typedSlug: string,
  directory: StoreDirectoryEntry[],
): StoreDirectoryEntry | null {
  if (typedSlug.length < 4) return null;
  const prefix = typedSlug.slice(0, 3);
  let best: StoreDirectoryEntry | null = null;
  let bestDist = 3;
  for (const d of directory) {
    if (d.slug === typedSlug) return null; // exact store exists — no suggestion
    if (Math.abs(d.slug.length - typedSlug.length) > 2) continue;
    if (!d.slug.startsWith(prefix)) continue;
    const dist = editDistance(typedSlug, d.slug, 2);
    if (dist <= 2 && dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

export interface StorePlayerStat {
  userId: string;
  username: string;
  displayName: string;
  photoUrl?: string;
  matches: number;
  wins: number;
  winRate: number;
}

export interface StoreHeroStat {
  hero: string;
  matches: number;
  wins: number;
  winRate: number;
}

export interface StoreFormatStat {
  format: string;
  matches: number;
}

export interface StoreStats {
  slug: string;
  name: string;
  totalMatches: number;
  uniquePlayers: number;
  players: StorePlayerStat[];
  topByWinRate: StorePlayerStat[];
  topByActivity: StorePlayerStat[];
  /** Store-wide hero + format mix. Populated as leaderboard docs refresh; may be empty. */
  heroes: StoreHeroStat[];
  formats: StoreFormatStat[];
}

/** Fold member-store rows into their canonical store (admin merge groups), then
 *  sort by matches. When the server aggregator has already baked the merge, most
 *  member rows won't exist and this is a near no-op. uniquePlayers is summed and
 *  may slightly over-count a player active at two merged venues — the detail page
 *  (getStoreStats) dedupes named players exactly. */
function mergeDirectoryByAlias(
  entries: StoreDirectoryEntry[],
  index: StoreAliasIndex,
): StoreDirectoryEntry[] {
  const byCanonical = new Map<string, StoreDirectoryEntry>();
  const out: StoreDirectoryEntry[] = [];
  for (const e of entries) {
    const group = groupForSlug(e.slug, index);
    if (!group) {
      out.push(e);
      continue;
    }
    const existing = byCanonical.get(group.canonicalSlug);
    if (existing) {
      existing.totalMatches += e.totalMatches;
      existing.uniquePlayers += e.uniquePlayers;
    } else {
      const merged: StoreDirectoryEntry = {
        slug: group.canonicalSlug,
        name: group.displayName,
        totalMatches: e.totalMatches,
        uniquePlayers: e.uniquePlayers,
      };
      byCanonical.set(group.canonicalSlug, merged);
      out.push(merged);
    }
  }
  out.sort((a, b) => b.totalMatches - a.totalMatches);
  return out;
}

const CACHE_TTL_MS = 10 * 60_000;
let cached: { at: number; stores: Promise<StoreDirectoryEntry[]> } | null = null;

export function invalidateStoreDirectoryCache() {
  cached = null;
}

/** The public list of stores. The store-aggregator function makes it every half hour
 *  from the venues of all players' matches. The rules for names and the admin's
 *  merges are applied here once more, so that a change shows before its next run. */
export function getStoreDirectory(): Promise<StoreDirectoryEntry[]> {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.stores;
  const stores = loadStoreDirectory();
  cached = { at: Date.now(), stores };
  stores.catch(invalidateStoreDirectoryCache);
  return stores;
}

async function loadStoreDirectory(): Promise<StoreDirectoryEntry[]> {
  const [snap, aliases] = await Promise.all([getDoc(doc(db, "storeAggregates", "_directory")), getStoreAliases()]);
  const rows = (snap.data()?.stores ?? []) as Array<{ s: string; n: string; m: number; p: number }>;
  const index = buildAliasIndex(aliases);
  return mergeDirectoryByAlias(
    rows
      .filter((r) => groupForSlug(r.s, index) || storeName(r.n))
      .map((r) => ({ slug: r.s, name: r.n, totalMatches: r.m, uniquePlayers: r.p })),
    index,
  );
}

/** Search the store directory by name (for the global search box), busiest store first. */
export async function searchStores(query: string, max = 5): Promise<StoreDirectoryEntry[]> {
  if (query.trim().length < 2) return [];
  const stores = await getStoreDirectory();
  return stores.filter((s) => storeNameMatchesQuery(s.name, query)).slice(0, max);
}

function storeStats(data: Omit<StoreStats, "topByActivity" | "topByWinRate">): StoreStats {
  const byWinRate = data.players.filter((p) => p.matches >= 5).sort((a, b) => b.winRate - a.winRate);
  return { ...data, topByActivity: data.players.slice(0, 10), topByWinRate: byWinRate.slice(0, 10) };
}

/** A store as the store-aggregator function has prepared it. */
async function getPreparedStore(slug: string): Promise<StoreStats | null> {
  const data = (await getDoc(doc(db, "storeAggregates", slug))).data();
  if (!data) return null;
  return storeStats({
    slug,
    name: data.name,
    totalMatches: data.totalMatches,
    uniquePlayers: data.uniquePlayers,
    // A prepared page can be older than a block.
    players: ((data.players ?? []) as StorePlayerStat[]).filter((p) => !isBlockedUser(p.userId)),
    heroes: data.heroes ?? [],
    formats: data.formats ?? [],
  });
}

/** A store that is too new for a prepared page: made from the players who list it. */
async function getNewStore(slug: string): Promise<StoreStats | null> {
  // The filters are the ones the rules ask for.
  const snap = await getDocs(
    query(
      collection(db, "leaderboard"),
      where("isPublic", "==", true),
      ...(auth.currentUser ? [] : [where("hideFromGuests", "==", false)]),
      where("venueSlugs", "array-contains", slug),
      fLimit(500),
    ),
  );
  let name = "";
  const players: StorePlayerStat[] = [];
  for (const entry of snap.docs.map((d) => d.data() as LeaderboardEntry)) {
    const here = (entry.venueBreakdown ?? []).filter((v) => slugifyStoreName(storeName(v.venue)) === slug);
    if (here.length === 0 || isBlockedUser(entry.userId)) continue;
    name ||= storeName(here[0].venue);
    // Two spellings of one store are two venues of the player.
    const matches = here.reduce((n, v) => n + v.matches, 0);
    const wins = here.reduce((n, v) => n + v.wins, 0);
    players.push({
      userId: entry.userId,
      username: entry.username,
      displayName: entry.displayName,
      photoUrl: entry.photoUrl,
      matches,
      wins,
      winRate: matches > 0 ? Math.round((wins / matches) * 1000) / 10 : 0,
    });
  }
  if (players.length === 0) return null;
  players.sort((a, b) => b.matches - a.matches);
  return storeStats({
    slug,
    name,
    totalMatches: players.reduce((n, p) => n + p.matches, 0),
    uniquePlayers: players.length,
    players,
    heroes: [],
    formats: [],
  });
}

async function getStoreStatsForSlug(slug: string): Promise<StoreStats | null> {
  return (await getPreparedStore(slug)) ?? getNewStore(slug);
}

/** Combine several member-store stat blocks into one merged store. Named
 *  players are deduped by userId; the counts of unnamed ones are summed. */
function combineStoreStats(slug: string, name: string, parts: StoreStats[]): StoreStats {
  const players = new Map<string, StorePlayerStat>();
  const heroes = new Map<string, StoreHeroStat>();
  const formats = new Map<string, number>();
  let totalMatches = 0;
  let anonymous = 0;
  for (const p of parts) {
    totalMatches += p.totalMatches;
    anonymous += Math.max(0, p.uniquePlayers - p.players.length);
    for (const pl of p.players) {
      const ex = players.get(pl.userId);
      if (ex) {
        ex.matches += pl.matches;
        ex.wins += pl.wins;
        ex.winRate = ex.matches > 0 ? Math.round((ex.wins / ex.matches) * 1000) / 10 : 0;
      } else {
        players.set(pl.userId, { ...pl });
      }
    }
    for (const h of p.heroes) {
      const ex = heroes.get(h.hero);
      if (ex) {
        ex.matches += h.matches;
        ex.wins += h.wins;
        ex.winRate = ex.matches > 0 ? Math.round((ex.wins / ex.matches) * 1000) / 10 : 0;
      } else {
        heroes.set(h.hero, { ...h });
      }
    }
    for (const f of p.formats) formats.set(f.format, (formats.get(f.format) || 0) + f.matches);
  }
  return storeStats({
    slug,
    name,
    totalMatches,
    uniquePlayers: players.size + anonymous,
    players: [...players.values()].sort((a, b) => b.matches - a.matches),
    heroes: [...heroes.values()].sort((a, b) => b.matches - a.matches).slice(0, 12),
    formats: [...formats.entries()]
      .map(([format, matches]) => ({ format, matches }))
      .sort((a, b) => b.matches - a.matches),
  });
}

/** Everything a store page shows, or null when there is no such store. Resolves admin
 *  merge groups: a member slug URL loads the merged canonical store. */
export async function getStoreStats(slug: string): Promise<StoreStats | null> {
  const normalizedSlug = slugifyStoreName(slug);
  if (!normalizedSlug) return null;

  const index = buildAliasIndex(await getStoreAliases());
  const group = groupForSlug(normalizedSlug, index);
  if (!group) return getStoreStatsForSlug(normalizedSlug);

  // Combine every member store into the canonical. After the server bake,
  // non-canonical member docs are gone, so this collapses to the merged doc.
  const parts = (
    await Promise.all(group.memberSlugs.map((m) => getStoreStatsForSlug(m)))
  ).filter((s): s is StoreStats => s !== null);
  if (parts.length === 0) return null;
  return combineStoreStats(group.canonicalSlug, group.displayName, parts);
}
