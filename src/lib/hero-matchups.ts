import {
  doc,
  writeBatch,
  collection,
  query,
  where,
  getDoc,
  getDocs,
  increment,
  type FieldValue,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { MatchRecord, HeroMatchupDoc } from "@/types";
import { getHeroByName } from "@/lib/heroes";
import {
  aggregateCommunityHeroMatchups,
  tallyMatchups,
  type CommunityMatchupCell,
  type CountTree,
  type MatchupChange,
} from "@/lib/hero-matchup-data";
import { readShardRows } from "@/lib/community-shards";
import {
  MATCHUP_SNAPSHOT_VERSION,
  fromMatchupRow,
  type MatchupManifest,
  type MatchupRow,
} from "@/lib/matchup-snapshot-format";

export { getMonthsForPreset, type CommunityMatchupCell } from "@/lib/hero-matchup-data";

// ── Helpers ──

/** Sanitize hero name for use in Firestore document IDs (forward slashes are forbidden). */
function safeHeroId(name: string): string {
  return name.replaceAll("/", "___");
}

function getHeroMatchupDocId(hero1: string, hero2: string, month: string): string {
  const sorted = [safeHeroId(hero1), safeHeroId(hero2)].sort();
  return `${sorted[0]}_${sorted[1]}_${month}`;
}

// ── Write: imports, edits and deletions ──

/** For a merging set(): the same tree with increments, which creates the doc if needed */
function asIncrements(counts: CountTree): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(counts).map(([key, n]) => [key, typeof n === "number" ? increment(n) : asIncrements(n)]),
  );
}

/** For update(), which only touches a doc that exists: field paths with increments */
function asFieldPaths(counts: CountTree, prefix = ""): Record<string, FieldValue> {
  return Object.assign(
    {},
    ...Object.entries(counts).map(([key, n]) =>
      typeof n === "number" ? { [prefix + key]: increment(n) } : asFieldPaths(n, `${prefix}${key}.`),
    ),
  );
}

function addToBatch(batch: WriteBatch, { hero1, hero2, month, counts }: MatchupChange): WriteBatch {
  const ref = doc(db, "heroMatchups", getHeroMatchupDocId(hero1, hero2, month));
  const updatedAt = new Date().toISOString();
  return counts.total > 0
    ? batch.set(ref, { hero1, hero2, month, ...asIncrements(counts), updatedAt }, { merge: true })
    : batch.update(ref, { ...asFieldPaths(counts), updatedAt });
}

/** Bring the community counters in line: these matches are new, those are gone. */
async function countMatchups(
  userId: string,
  added: readonly MatchRecord[],
  removed: readonly MatchRecord[] = [],
): Promise<void> {
  const changes = tallyMatchups(userId, added, removed);
  for (let i = 0; i < changes.length; i += 400) {
    const group = changes.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const change of group) addToBatch(batch, change);
    await batch.commit().catch((err) => {
      if (group.every((change) => change.counts.total > 0)) throw err;
      // A pair that was never counted has no doc and fails the whole batch: one at a time, then
      return Promise.allSettled(group.map((change) => addToBatch(writeBatch(db), change).commit()));
    });
  }
  if (changes.length > 0) invalidateMatchupCaches();
}

/** Count new matches. The counters only add up: never pass matches that were counted before. */
export function updateCommunityHeroMatchups(userId: string, matches: MatchRecord[]): Promise<void> {
  return countMatchups(userId, matches);
}

/** Take deleted matches out again. */
export function decrementCommunityHeroMatchups(userId: string, matches: MatchRecord[]): Promise<void> {
  return countMatchups(userId, [], matches);
}

/** After an edit: `matches` as they were, `updates` as the player changed them. */
export function recountEditedMatches(
  userId: string,
  matches: MatchRecord[],
  updates: Partial<MatchRecord>,
): Promise<void> {
  return countMatchups(
    userId,
    matches.map((m) => ({ ...m, ...updates })),
    matches,
  );
}

// ── Read: Fetch community matchup data ──

// In-memory caches. The RAW docs are cached per month-set (several slots),
// because format / rated / eventType are applied client-side to the same
// docs — a single result slot keyed on all four meant every filter click on
// /matchups (and every hop between /meta, /matchups and matchupmania, which
// ask for different month sets) re-read the collection: 9,533 docs for the
// all-time view.
const CACHE_TTL = 15 * 60_000; // 15 minutes
const RAW_CACHE_SLOTS = 8;
const rawDocCache = new Map<string, { docs: HeroMatchupDoc[]; ts: number }>();
const rawInflight = new Map<string, Promise<HeroMatchupDoc[]>>();
const resultCache = new Map<string, { data: CommunityMatchupCell[]; ts: number }>();

/** Drop every cached read after a write to heroMatchups (imports, edits, rebuilds). */
export function invalidateMatchupCaches(): void {
  rawDocCache.clear();
  resultCache.clear();
}

/** Read the matchup docs themselves. No months means all time, ~14,000 docs. */
async function queryMatchupDocs(months: string[]): Promise<HeroMatchupDoc[]> {
  const col = collection(db, "heroMatchups");
  // Firestore `in` supports up to 30 values; past that, fetch all and filter here
  const filtered = months.length > 0 && months.length <= 30;
  const snap = await getDocs(filtered ? query(col, where("month", "in", months)) : col);
  const docs = snap.docs.map((d) => d.data() as HeroMatchupDoc);
  return months.length > 30 ? docs.filter((d) => months.includes(d.month)) : docs;
}

/** A snapshot this old means the daily job isn't running. */
const SNAPSHOT_STALE_MS = 3 * 24 * 60 * 60_000;

/**
 * The same docs out of the ready-made daily totals (see matchup-snapshot-format),
 * with the months that aren't in there read live. "All time" comes back as one doc
 * per pair. Null when there is no usable snapshot.
 */
async function readMatchupSnapshot(months: string[]): Promise<HeroMatchupDoc[] | null> {
  const manifest = (await getDoc(doc(db, "community", "_matchups"))).data() as MatchupManifest | undefined;
  if (manifest?.v !== MATCHUP_SNAPSHOT_VERSION) return null;
  if (!(Date.now() - Date.parse(manifest.updatedAt) < SNAPSHOT_STALE_MS)) return null;

  const { parts, through, updatedAt } = manifest;
  const allTime = months.length === 0;
  const ready = allTime ? ["all"] : months.filter((m) => parts[m]);
  const missing = months.filter((m) => !parts[m]);
  const [live, ...shards] = await Promise.all([
    allTime
      ? getDocs(query(collection(db, "heroMatchups"), where("month", ">", through))).then((s) =>
          s.docs.map((d) => d.data() as HeroMatchupDoc),
        )
      : missing.length > 0
        ? queryMatchupDocs(missing)
        : [],
    ...ready.flatMap((key) =>
      Array.from({ length: parts[key] }, (_, i) =>
        readShardRows<MatchupRow>(`_matchups_${key}_${i}`, updatedAt).then((rows) =>
          rows ? rows.map((row) => fromMatchupRow(row, key)) : null,
        ),
      ),
    ),
  ]);
  if (shards.some((docs) => !docs)) return null; // caught in the middle of a publish
  // In the order Firestore returns the docs themselves: Matchup Mania picks its
  // rounds by position, and all players should get the same ones.
  const id = (d: HeroMatchupDoc) => getHeroMatchupDocId(d.hero1, d.hero2, d.month);
  return [...shards.flatMap((docs) => docs ?? []), ...live]
    .map((d) => ({ d, id: id(d) }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ d }) => d);
}

async function fetchMatchupDocs(months: string[]): Promise<HeroMatchupDoc[]> {
  const key = months.join(",");
  const hit = rawDocCache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.docs;
  const pending = rawInflight.get(key);
  if (pending) return pending;

  const p = (async () => {
    try {
      const stored = (await readMatchupSnapshot(months).catch(() => null)) ?? (await queryMatchupDocs(months));
      // Browsers write these counters: only show heroes that exist
      const docs = stored.filter((d) => getHeroByName(d.hero1) && getHeroByName(d.hero2));
      if (rawDocCache.size >= RAW_CACHE_SLOTS) {
        // Evict the oldest slot (Map iteration is insertion-ordered).
        const oldest = rawDocCache.keys().next().value;
        if (oldest !== undefined) rawDocCache.delete(oldest);
      }
      rawDocCache.set(key, { docs, ts: Date.now() });
      return docs;
    } finally {
      rawInflight.delete(key);
    }
  })();
  rawInflight.set(key, p);
  return p;
}

/**
 * Fetch aggregated community hero matchup data.
 * @param months — list of months to include (empty = all time)
 * @param format — optional format filter
 * @param rated — optional "rated" | "unrated" filter
 */
/**
 * Targeted community matchup lookup for a small set of hero pairs (e.g. the
 * matchups in a post-import recap). For each pair, queries the heroMatchups
 * collection by the sorted hero1/hero2 fields and aggregates across all months.
 * Returns a map keyed by `${heroPlayed}|${opponentHero}` with the community
 * win rate from the player's perspective. Best-effort: failures yield an
 * empty map so the recap still renders.
 */
export async function getCommunityMatchups(
  pairs: { heroPlayed: string; opponentHero: string }[],
): Promise<Map<string, { winRate: number; total: number }>> {
  const out = new Map<string, { winRate: number; total: number }>();
  if (pairs.length === 0) return out;

  // Dedupe by canonical sorted pair so we run one query per distinct matchup.
  const byCanonical = new Map<string, { heroPlayed: string; opponentHero: string }[]>();
  for (const p of pairs) {
    if (!p.heroPlayed || !p.opponentHero) continue;
    const sorted = [p.heroPlayed, p.opponentHero].sort();
    const canon = `${sorted[0]}___${sorted[1]}`;
    const list = byCanonical.get(canon) ?? [];
    list.push(p);
    byCanonical.set(canon, list);
  }

  const col = collection(db, "heroMatchups");
  await Promise.all(
    [...byCanonical.entries()].map(async ([canon, originals]) => {
      try {
        const [h1, h2] = canon.split("___");
        const snap = await getDocs(query(col, where("hero1", "==", h1), where("hero2", "==", h2)));
        let hero1Wins = 0, hero2Wins = 0, draws = 0, total = 0;
        for (const d of snap.docs) {
          const data = d.data() as HeroMatchupDoc;
          hero1Wins += data.hero1Wins || 0;
          hero2Wins += data.hero2Wins || 0;
          draws += data.draws || 0;
          total += data.total || 0;
        }
        if (total === 0) return;
        for (const p of originals) {
          // Orient win rate to the player's hero.
          const playerIsHero1 = p.heroPlayed === h1;
          const playerWins = playerIsHero1 ? hero1Wins : hero2Wins;
          out.set(`${p.heroPlayed}|${p.opponentHero}`, {
            winRate: Math.round((playerWins / total) * 1000) / 10,
            total,
          });
        }
      } catch {
        // Skip this pair on error.
      }
    }),
  );
  return out;
}

export async function getCommunityHeroMatchups(
  months: string[],
  format?: string,
  rated?: "rated" | "unrated",
  eventType?: string,
): Promise<CommunityMatchupCell[]> {
  const cacheKey = `${months.join(",")}_${format || ""}_${rated || ""}_${eventType || ""}`;
  const cachedResult = resultCache.get(cacheKey);
  if (cachedResult && Date.now() - cachedResult.ts < CACHE_TTL) {
    return cachedResult.data;
  }

  const docs = await fetchMatchupDocs(months);

  const result = aggregateCommunityHeroMatchups(docs, format, rated, eventType);

  if (resultCache.size >= 32) {
    const oldest = resultCache.keys().next().value;
    if (oldest !== undefined) resultCache.delete(oldest);
  }
  resultCache.set(cacheKey, { data: result, ts: Date.now() });
  return result;
}
