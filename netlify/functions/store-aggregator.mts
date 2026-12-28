// Materializes per-store aggregates from the leaderboard collection.
//
// Why:
//   The /stores directory + per-store pages otherwise have to read the entire
//   public leaderboard collection client-side and aggregate in the browser.
//   This function precomputes a directory doc + one doc per store on a schedule
//   so the client just reads a single doc.
//
// Schedule:
//   Runs every 30 minutes. The handler is "smart":
//     - Once a day, and after a change of the rules (RULES), runs a FULL re-aggregate.
//     - Otherwise runs INCREMENTAL: pulls leaderboard entries updated since the
//       last incremental run and re-aggregates only the stores those entries
//       touched.
//
// Manual triggers (auth via FIREBASE_SERVICE_ACCOUNT + AGGREGATOR_TOKEN):
//   GET /.netlify/functions/store-aggregator?mode=full&token=...
//   GET /.netlify/functions/store-aggregator?mode=incremental&token=...
//
// Writes:
//   storeAggregates/_directory  — { stores: [...], updatedAt, count }
//   storeAggregates/_meta       — { lastFullSyncAt, lastIncrementalAt, rules }
//   storeAggregates/{slug}      — { slug, name, totalMatches, uniquePlayers,
//                                   players: [...], updatedAt }

import type { Config } from "@netlify/functions";
import type { WriteBatch } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin.ts";
import { slugifyStoreName, storeName, storeSlugs } from "../../src/lib/venue-normalize.ts";

interface VenueBreakdownEntry {
  venue: string;
  matches: number;
  wins: number;
  winRate: number;
  heroes?: { hero: string; matches: number; wins: number }[];
  formats?: { format: string; matches: number }[];
}

interface HeroStat {
  hero: string;
  matches: number;
  wins: number;
  winRate: number;
}
interface FormatStat {
  format: string;
  matches: number;
}

interface LeaderboardDoc {
  /** Name of the document; the same as userId. */
  id: string;
  userId: string;
  username: string;
  displayName: string;
  photoUrl?: string;
  isPublic?: boolean;
  hideFromGuests?: boolean;
  venueBreakdown?: VenueBreakdownEntry[];
  venueSlugs?: string[];
  updatedAt?: string;
}

interface PlayerStat {
  userId: string;
  username: string;
  displayName: string;
  photoUrl?: string;
  matches: number;
  wins: number;
  winRate: number;
}

interface StoreAggregate {
  slug: string;
  name: string;
  totalMatches: number;
  uniquePlayers: number;
  players: PlayerStat[];
  heroes?: HeroStat[];
  formats?: FormatStat[];
}

/** Compact directory entry — short field names to keep the listing doc
 *  under Firestore's 1MB limit even with thousands of stores. The client
 *  expands these back to full names on read. */
interface CompactDirectoryEntry {
  s: string; // slug
  n: string; // name
  m: number; // totalMatches
  p: number; // uniquePlayers
}

// Hard-blocked test/spam accounts — never counted or named in store aggregates.
// Mirror of src/lib/blocked-users.ts (the function is a separate bundle).
const BLOCKED_USER_IDS = new Set<string>([
  "L7Vd2uSxm8dKW2TSwo9Rd8ZFEYB3", // testtest / agentazoni — test account
]);

const FULL_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Count up after a change to what a store is called or where its page is
 *  (src/lib/venue-normalize.ts), so that the next run makes all pages again. */
const RULES = 2;
const MAX_PLAYERS_PER_STORE = 100;
// Single-match "stores" are usually one-off venues or typos. Skip them
// from the directory listing only — per-store docs are still written for
// everything, so direct /stores/[slug] URLs work for the long tail.
const DIRECTORY_MIN_MATCHES = 2;
// Hard cap to keep us well under Firestore's 1MB doc size limit even
// in worst-case future growth. With compact field names below, each
// directory entry is ~70 bytes, so 8000 entries = ~600KB. Plenty of headroom.
const DIRECTORY_MAX_STORES = 8000;

function pickCanonical(variants: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [name, count] of variants.entries()) {
    if (count > bestCount) {
      best = name;
      bestCount = count;
    }
  }
  return best;
}

/** Admin-defined store merge group (mirror of src/lib/store-aliases.ts). */
interface StoreAliasGroup {
  canonicalSlug: string;
  displayName: string;
  memberSlugs: string[];
}

type StoreBucket = {
  nameVariants: Map<string, number>;
  totalMatches: number;
  // Every player who logged matches here (public + private) — the honest count.
  playerIds: Set<string>;
  // The named leaderboard shown on the store page: only players anyone may see.
  players: Map<string, PlayerStat>;
  // Aggregate hero + format mix (anonymous — includes private players' counts).
  heroes: Map<string, { matches: number; wins: number }>;
  formats: Map<string, number>;
};

function newBucket(): StoreBucket {
  return {
    nameVariants: new Map(),
    totalMatches: 0,
    playerIds: new Set(),
    players: new Map(),
    heroes: new Map(),
    formats: new Map(),
  };
}

/** Fold every member bucket into its canonical bucket, drop the members, and
 *  force the canonical display name. Runs before the top-N slice so merged data
 *  is ranked. Member docs then disappear from the directory automatically. */
function foldAliases(buckets: Map<string, StoreBucket>, groups: StoreAliasGroup[]): void {
  for (const g of groups) {
    const present = g.memberSlugs.filter((s) => buckets.has(s));
    if (present.length === 0) continue;
    let target = buckets.get(g.canonicalSlug);
    if (!target) {
      target = newBucket();
      buckets.set(g.canonicalSlug, target);
    }
    for (const slug of present) {
      if (slug === g.canonicalSlug) continue;
      const src = buckets.get(slug)!;
      target.totalMatches += src.totalMatches;
      for (const id of src.playerIds) target.playerIds.add(id);
      for (const [uid, p] of src.players) {
        const ex = target.players.get(uid);
        if (ex) {
          ex.matches += p.matches;
          ex.wins += p.wins;
          ex.winRate = ex.matches > 0 ? Math.round((ex.wins / ex.matches) * 1000) / 10 : 0;
        } else {
          target.players.set(uid, { ...p });
        }
      }
      for (const [hero, d] of src.heroes) {
        const ex = target.heroes.get(hero);
        if (ex) {
          ex.matches += d.matches;
          ex.wins += d.wins;
        } else {
          target.heroes.set(hero, { ...d });
        }
      }
      for (const [fmt, m] of src.formats) target.formats.set(fmt, (target.formats.get(fmt) || 0) + m);
      buckets.delete(slug);
    }
    target.nameVariants = new Map([[g.displayName, Number.MAX_SAFE_INTEGER]]);
  }
}

/** Given a list of leaderboard docs, build per-slug aggregates (with merges applied). */
function aggregate(docs: LeaderboardDoc[], aliasGroups: StoreAliasGroup[] = []): Map<string, StoreAggregate> {
  const buckets = new Map<string, StoreBucket>();

  for (const entry of docs) {
    if (BLOCKED_USER_IDS.has(entry.userId)) continue;
    if (!entry.venueBreakdown || entry.venueBreakdown.length === 0) continue;
    for (const v of entry.venueBreakdown) {
      const displayName = storeName(v.venue);
      if (!displayName) continue;
      const slug = slugifyStoreName(displayName);
      if (!slug || slug.length < 2) continue;

      let bucket = buckets.get(slug);
      if (!bucket) {
        bucket = {
          nameVariants: new Map<string, number>(),
          totalMatches: 0,
          playerIds: new Set<string>(),
          players: new Map<string, PlayerStat>(),
          heroes: new Map<string, { matches: number; wins: number }>(),
          formats: new Map<string, number>(),
        };
        buckets.set(slug, bucket);
      }
      bucket.nameVariants.set(displayName, (bucket.nameVariants.get(displayName) || 0) + 1);
      bucket.totalMatches += v.matches;
      bucket.playerIds.add(entry.userId);
      for (const h of v.heroes || []) {
        const cur = bucket.heroes.get(h.hero) || { matches: 0, wins: 0 };
        cur.matches += h.matches;
        cur.wins += h.wins;
        bucket.heroes.set(h.hero, cur);
      }
      for (const f of v.formats || []) {
        bucket.formats.set(f.format, (bucket.formats.get(f.format) || 0) + f.matches);
      }

      // Anyone can read these docs, so players who are private or hide from
      // guests are counted above but never identified.
      if (entry.isPublic !== true || entry.hideFromGuests) continue;
      const existing = bucket.players.get(entry.userId);
      if (existing) {
        existing.matches += v.matches;
        existing.wins += v.wins;
        existing.winRate =
          existing.matches > 0 ? Math.round((existing.wins / existing.matches) * 1000) / 10 : 0;
      } else {
        bucket.players.set(entry.userId, {
          userId: entry.userId,
          username: entry.username,
          displayName: entry.displayName,
          photoUrl: entry.photoUrl,
          matches: v.matches,
          wins: v.wins,
          winRate: v.winRate,
        });
      }
    }
  }

  // Apply admin store merges before ranking/slicing so combined data wins.
  foldAliases(buckets, aliasGroups);

  const result = new Map<string, StoreAggregate>();
  for (const [slug, bucket] of buckets.entries()) {
    const players = [...bucket.players.values()]
      .sort((a, b) => b.matches - a.matches)
      .slice(0, MAX_PLAYERS_PER_STORE);
    result.set(slug, {
      slug,
      name: pickCanonical(bucket.nameVariants),
      totalMatches: bucket.totalMatches,
      uniquePlayers: bucket.playerIds.size,
      players,
      heroes: [...bucket.heroes.entries()]
        .sort((a, b) => b[1].matches - a[1].matches)
        .slice(0, 12)
        .map(([hero, d]) => ({
          hero,
          matches: d.matches,
          wins: d.wins,
          winRate: d.matches > 0 ? Math.round((d.wins / d.matches) * 1000) / 10 : 0,
        })),
      formats: [...bucket.formats.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([format, matches]) => ({ format, matches })),
    });
  }
  return result;
}

// NOTE: these read ALL leaderboard docs (public + private). The admin SDK
// bypasses security rules so it can. Private players are COUNTED in a store's
// uniquePlayers/totalMatches (they did log matches there), but aggregate() omits
// them from the named `players` list so no private identity is exposed.
//
// Every read projects to the fields aggregate() touches: a heavy player's doc
// carries ~50 KB of heroBreakdownDetailed/eventKeys that this function never
// looks at, so the projection cuts bandwidth 10–50× per run.
const LEADERBOARD_FIELDS = [
  "userId",
  "username",
  "displayName",
  "photoUrl",
  "isPublic",
  "hideFromGuests",
  "venueBreakdown",
  "venueSlugs",
  "updatedAt",
] as const;

async function fetchAllLeaderboard(): Promise<LeaderboardDoc[]> {
  const db = getAdminDb();
  const snap = await db.collection("leaderboard").select(...LEADERBOARD_FIELDS).get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as LeaderboardDoc);
}

async function fetchStoreAliases(): Promise<StoreAliasGroup[]> {
  const snap = await getAdminDb().collection("admin").doc("storeAliases").get();
  return ((snap.data()?.groups as StoreAliasGroup[]) || []).filter(
    (g) => g.canonicalSlug && g.memberSlugs?.length,
  );
}

async function fetchChangedLeaderboard(sinceIso: string): Promise<LeaderboardDoc[]> {
  const db = getAdminDb();
  const snap = await db
    .collection("leaderboard")
    .where("updatedAt", ">", sinceIso)
    .select(...LEADERBOARD_FIELDS)
    .get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as LeaderboardDoc);
}

async function fetchLeaderboardByVenueSlug(slug: string): Promise<LeaderboardDoc[]> {
  const db = getAdminDb();
  const snap = await db
    .collection("leaderboard")
    .where("venueSlugs", "array-contains", slug)
    .select(...LEADERBOARD_FIELDS)
    .get();
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as LeaderboardDoc);
}

/** Firestore takes up to 500 writes in one go. A scheduled function has little time, so
 *  the parts are sent side by side. */
async function inBatches<T>(items: T[], add: (batch: WriteBatch, item: T) => void): Promise<void> {
  const db = getAdminDb();
  const commits: Promise<unknown>[] = [];
  for (let i = 0; i < items.length; i += 400) {
    const batch = db.batch();
    for (const item of items.slice(i, i + 400)) add(batch, item);
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

async function writeAggregates(
  aggregates: Map<string, StoreAggregate>,
  mode: "full" | "incremental",
  affectedSlugsForIncremental?: Set<string>,
): Promise<{ written: number; deleted: number }> {
  const db = getAdminDb();
  const pages = db.collection("storeAggregates");
  const updatedAt = new Date().toISOString();
  await inBatches([...aggregates.values()], (batch, agg) => batch.set(pages.doc(agg.slug), { ...agg, updatedAt }));

  // Stores that are gone: renamed venues, removed users, texts that are no store name.
  let gone: string[];
  if (mode === "full") {
    const existing = (await pages.select().get()).docs.map((d) => d.id);
    gone = existing.filter((id) => !id.startsWith("_") && !aggregates.has(id));
  } else {
    // Only the ones this run looked at.
    gone = [...(affectedSlugsForIncremental ?? [])].filter((slug) => !aggregates.has(slug));
  }
  await inBatches(gone, (batch, slug) => batch.delete(pages.doc(slug)));

  return { written: aggregates.size, deleted: gone.length };
}

/** Writes the list of stores, busiest first. `totalAggregated` counts all stores, also
 *  those too small for the list. */
async function writeDirectory(entries: CompactDirectoryEntry[], totalAggregated: number): Promise<number> {
  const stores = entries.sort((a, b) => b.m - a.m).slice(0, DIRECTORY_MAX_STORES);
  await getAdminDb().collection("storeAggregates").doc("_directory").set({
    // Tagged with v2 so the client knows to decode compact field names.
    v: 2,
    stores,
    count: stores.length,
    totalAggregated,
    minMatches: DIRECTORY_MIN_MATCHES,
    updatedAt: new Date().toISOString(),
  });
  return stores.length;
}

function directoryEntry(agg: StoreAggregate): CompactDirectoryEntry {
  return { s: agg.slug, n: agg.name, m: agg.totalMatches, p: agg.uniquePlayers };
}

/** Replaces or removes only the affected stores in the list; the daily full run makes
 *  all of it, and the count of all stores, again. */
async function patchDirectory(
  aggregates: Map<string, StoreAggregate>,
  affectedSlugs: Set<string>,
): Promise<number> {
  const data = (await getAdminDb().collection("storeAggregates").doc("_directory").get()).data();
  const bySlug = new Map(((data?.stores ?? []) as CompactDirectoryEntry[]).map((e) => [e.s, e]));
  for (const slug of affectedSlugs) {
    const agg = aggregates.get(slug);
    if (agg && agg.totalMatches >= DIRECTORY_MIN_MATCHES) bySlug.set(slug, directoryEntry(agg));
    else bySlug.delete(slug);
  }
  return writeDirectory([...bySlug.values()], data?.totalAggregated ?? bySlug.size);
}

function storesOf(entry: LeaderboardDoc): string[] {
  return storeSlugs((entry.venueBreakdown || []).map((v) => v.venue));
}

/** Entries written under older rules, or by a tab that is still open with them, list
 *  other addresses. The incremental run finds a store's players only through this list. */
async function correctStoreLists(entries: LeaderboardDoc[]): Promise<number> {
  const db = getAdminDb();
  const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
  const wrong = entries.filter((e) => !same(e.venueSlugs || [], storesOf(e)));
  await inBatches(wrong, (batch, e) => batch.update(db.collection("leaderboard").doc(e.id), { venueSlugs: storesOf(e) }));
  return wrong.length;
}

async function runFull() {
  const t0 = Date.now();
  const [docs, aliasGroups] = await Promise.all([fetchAllLeaderboard(), fetchStoreAliases()]);
  const aggregates = aggregate(docs, aliasGroups);
  const all = [...aggregates.values()];
  const [{ written, deleted }, stores, corrected] = await Promise.all([
    writeAggregates(aggregates, "full"),
    writeDirectory(all.filter((a) => a.totalMatches >= DIRECTORY_MIN_MATCHES).map(directoryEntry), all.length),
    correctStoreLists(docs),
  ]);
  const now = new Date().toISOString();
  await getAdminDb()
    .collection("storeAggregates")
    .doc("_meta")
    .set(
      { lastFullSyncAt: now, lastIncrementalAt: now, leaderboardDocsRead: docs.length, rules: RULES },
      { merge: true },
    );
  return { stores, written, deleted, corrected, ms: Date.now() - t0 };
}

async function runIncremental(sinceIso: string): Promise<{
  stores: number;
  written: number;
  deleted: number;
  changedDocs: number;
  affectedSlugs: number;
  ms: number;
}> {
  const t0 = Date.now();
  const [changed, aliasGroups] = await Promise.all([
    fetchChangedLeaderboard(sinceIso),
    fetchStoreAliases(),
  ]);
  if (changed.length === 0) {
    const now = new Date().toISOString();
    await getAdminDb()
      .collection("storeAggregates")
      .doc("_meta")
      .set({ lastIncrementalAt: now }, { merge: true });
    return { stores: 0, written: 0, deleted: 0, changedDocs: 0, affectedSlugs: 0, ms: Date.now() - t0 };
  }

  // Collect every slug any changed entry currently touches. We also need to
  // re-check stores those users previously belonged to — but since we don't
  // track prior state, the daily full run catches that drift.
  await correctStoreLists(changed);
  const affectedSlugs = new Set(changed.flatMap(storesOf));

  // Expand affected slugs to full merge groups so the canonical doc recomputes
  // and stale member docs get deleted (they're absent from the folded aggregate).
  const memberToGroup = new Map<string, StoreAliasGroup>();
  for (const g of aliasGroups) for (const m of g.memberSlugs) memberToGroup.set(m, g);
  for (const slug of [...affectedSlugs]) {
    const g = memberToGroup.get(slug);
    if (g) {
      affectedSlugs.add(g.canonicalSlug);
      for (const m of g.memberSlugs) affectedSlugs.add(m);
    }
  }

  // For each affected slug, fetch the current full player set via the
  // array-contains index and rebuild that store's aggregate.
  const allDocsForAffectedStores: LeaderboardDoc[] = [];
  // Process sequentially to avoid hammering Firestore with parallel queries.
  for (const slug of affectedSlugs) {
    const docs = await fetchLeaderboardByVenueSlug(slug);
    allDocsForAffectedStores.push(...docs);
  }

  // Dedup the docs and aggregate.
  const seen = new Set<string>();
  const unique: LeaderboardDoc[] = [];
  for (const d of allDocsForAffectedStores) {
    if (!seen.has(d.userId)) {
      seen.add(d.userId);
      unique.push(d);
    }
  }
  const aggregates = aggregate(unique, aliasGroups);
  // Restrict to only the affected slugs (don't accidentally touch unrelated
  // stores that happened to be in the joined doc set).
  for (const slug of [...aggregates.keys()]) {
    if (!affectedSlugs.has(slug)) aggregates.delete(slug);
  }

  const { written, deleted } = await writeAggregates(aggregates, "incremental", affectedSlugs);
  const stores = await patchDirectory(aggregates, affectedSlugs);
  const now = new Date().toISOString();
  await getAdminDb()
    .collection("storeAggregates")
    .doc("_meta")
    .set({ lastIncrementalAt: now }, { merge: true });

  return {
    stores,
    written,
    deleted,
    changedDocs: changed.length,
    affectedSlugs: affectedSlugs.size,
    ms: Date.now() - t0,
  };
}

async function getMeta(): Promise<{ lastFullSyncAt?: string; lastIncrementalAt?: string; rules?: number }> {
  const snap = await getAdminDb().collection("storeAggregates").doc("_meta").get();
  return snap.data() || {};
}

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const tokenParam = url.searchParams.get("token");
  const requiredToken = process.env.AGGREGATOR_TOKEN;
  const requestedMode = url.searchParams.get("mode");

  // Manual invocations (with ?mode=...) require the shared-secret token.
  // Scheduled invocations don't pass mode and skip the token check.
  if (requestedMode && requiredToken && tokenParam !== requiredToken) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const meta = await getMeta();
    const now = Date.now();
    const lastFullAt = meta.lastFullSyncAt ? new Date(meta.lastFullSyncAt).getTime() : 0;
    const staleFull = now - lastFullAt > FULL_SYNC_INTERVAL_MS || meta.rules !== RULES;

    const forceFull = requestedMode === "full";
    const forceIncremental = requestedMode === "incremental";

    let result: unknown;
    if (forceFull || (!forceIncremental && (staleFull || !meta.lastIncrementalAt))) {
      console.log("[store-aggregator] Running FULL sync");
      result = await runFull();
    } else {
      const since = meta.lastIncrementalAt!;
      console.log(`[store-aggregator] Running INCREMENTAL sync since ${since}`);
      result = await runIncremental(since);
    }

    console.log("[store-aggregator] Done:", JSON.stringify(result));
    return new Response(JSON.stringify({ ok: true, result }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    console.error("[store-aggregator] Fatal:", err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }
}

// Run every 30 minutes. The handler decides full vs incremental.
// First scheduled run after deploy will detect missing _meta and run a full sync.
export const config: Config = {
  schedule: "*/30 * * * *",
};
