/**
 * Knowledge Graph sync — pulls public fab-stats data from Firestore and
 * upserts it into Neo4j. Idempotent (MERGE-based), runs nightly.
 *
 * What gets synced (v1):
 *   - Players      from `leaderboard/*`
 *   - Heroes       from heroes mentioned in matchups + leaderboard topHero
 *   - Matchups     from `heroMatchups/*`  (Hero -[MATCHUP_WITH]- Hero with weights)
 *   - Articles     from `articles/*`      (status: published)
 *
 * Players who left, went private or hid from spotlights are taken out again.
 *
 * Not synced yet (intentional — too much data for v1):
 *   - Individual Match nodes (would be ~millions of nodes)
 *   - Event nodes (will add when we wire up event entity pages)
 *
 * Reads the leaderboard ONCE with a field projection (it used to scan it twice,
 * full docs — ~7,600 reads and tens of MB) and writes in UNWIND batches of 500
 * (it used to await one MERGE per node/edge: 6–10k serial round trips to Aura,
 * minutes against the function's time limit).
 *
 * Required env: FIREBASE_SERVICE_ACCOUNT, NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD
 */
import type { Config } from "@netlify/functions";
import { getAdminDb } from "./firebase-admin.ts";
import {
  ensureSchema,
  runCypher,
  upsertNodes,
  upsertRelation,
  upsertRelations,
  closeDriver,
} from "../../src/lib/kg/neo4j-client.ts";

interface SyncStats {
  players: number;
  heroes: number;
  matchups: number;
  articles: number;
  errors: number;
  durationMs: number;
}

interface PlayerRow {
  id: string;
  username?: string;
  displayName?: string;
  photoUrl?: string;
  totalMatches?: number;
  totalWins?: number;
  winRate?: number;
  eloRating?: number;
  topHero?: string;
  topHeroMatches?: number;
  uniqueHeroes?: number;
  teamId?: string;
  teamName?: string;
}

/** One projected leaderboard read, filtered to public, non-hidden players. */
async function loadPlayers(): Promise<PlayerRow[]> {
  const db = getAdminDb();
  const snap = await db
    .collection("leaderboard")
    .select(
      "username", "displayName", "photoUrl", "totalMatches", "totalWins", "winRate",
      "eloRating", "topHero", "topHeroMatches", "uniqueHeroes", "teamId", "teamName",
      "isPublic", "hideFromSpotlight",
    )
    .get();
  const rows: PlayerRow[] = [];
  for (const doc of snap.docs) {
    const data = doc.data();
    if (data.isPublic === false) continue; // honor user privacy
    if (data.hideFromSpotlight) continue;
    rows.push({ id: doc.id, ...(data as Omit<PlayerRow, "id">) });
  }
  return rows;
}

async function syncPlayers(players: PlayerRow[]): Promise<{ count: number; heroes: Set<string> }> {
  const heroes = new Set<string>();

  await upsertNodes(
    "Player",
    players.map((p) => ({
      id: p.id,
      properties: {
        username: p.username ?? "",
        displayName: p.displayName ?? "",
        photoUrl: p.photoUrl ?? null,
        totalMatches: p.totalMatches ?? 0,
        totalWins: p.totalWins ?? 0,
        winRate: p.winRate ?? 0,
        eloRating: p.eloRating ?? null,
        topHero: p.topHero ?? null,
        uniqueHeroes: p.uniqueHeroes ?? 0,
        teamId: p.teamId ?? null,
        teamName: p.teamName ?? null,
      },
    })),
  );

  const teams = new Map<string, string>();
  const memberships: { fromId: string; toId: string }[] = [];
  for (const p of players) {
    if (p.topHero) heroes.add(p.topHero); // edges are created after Hero nodes exist
    if (p.teamId && p.teamName) {
      teams.set(p.teamId, p.teamName);
      memberships.push({ fromId: p.id, toId: p.teamId });
    }
  }
  await upsertNodes("Team", [...teams.entries()].map(([id, name]) => ({ id, properties: { name } })));
  await upsertRelations("Player", "MEMBER_OF_TEAM", "Team", memberships);

  return { count: players.length, heroes };
}

/** The sync only adds and updates, so players missing from the list are removed here. */
async function dropAbsentPlayers(players: PlayerRow[]): Promise<void> {
  if (players.length === 0) return; // a failed read, not an empty site
  await runCypher("MATCH (p:Player) WHERE NOT p.id IN $ids DETACH DELETE p", { ids: players.map((p) => p.id) });
}

interface MatchupDoc {
  hero1: string;
  hero2: string;
  hero1Wins: number;
  hero2Wins: number;
  draws: number;
  total: number;
}

async function syncMatchups(seedHeroes: Set<string>): Promise<{ matchups: number; heroes: number }> {
  const db = getAdminDb();
  // heroMatchups is keyed per MONTH. Aggregate across months per hero pair
  // (hero1 = alphabetically first) before writing — a single edge must hold
  // the pair's total, not whichever month happened to write last. Persist
  // hero1/hero2 names so queries attribute wins by name, not position.
  const snap = await db
    .collection("heroMatchups")
    .select("hero1", "hero2", "hero1Wins", "hero2Wins", "draws", "total")
    .get();
  const heroSet = new Set<string>(seedHeroes);
  const agg = new Map<
    string,
    { hero1: string; hero2: string; h1: number; h2: number; draws: number; total: number }
  >();

  for (const doc of snap.docs) {
    const d = doc.data() as MatchupDoc;
    if (!d.hero1 || !d.hero2) continue;
    let hero1 = d.hero1;
    let hero2 = d.hero2;
    let h1 = d.hero1Wins ?? 0;
    let h2 = d.hero2Wins ?? 0;
    if (hero1 > hero2) {
      [hero1, hero2] = [hero2, hero1];
      [h1, h2] = [h2, h1];
    }
    heroSet.add(hero1);
    heroSet.add(hero2);
    const key = `${hero1} ${hero2}`;
    const cur = agg.get(key) ?? { hero1, hero2, h1: 0, h2: 0, draws: 0, total: 0 };
    cur.h1 += h1;
    cur.h2 += h2;
    cur.draws += d.draws ?? 0;
    cur.total += d.total ?? 0;
    agg.set(key, cur);
  }

  // Materialize all heroes first so MERGE-on-id can target them.
  await upsertNodes("Hero", [...heroSet].map((hero) => ({ id: hero, properties: { name: hero } })));

  const edges: { fromId: string; toId: string; properties: Record<string, unknown> }[] = [];
  for (const r of agg.values()) {
    if (r.total === 0) continue;
    edges.push({
      fromId: r.hero1,
      toId: r.hero2,
      properties: {
        hero1: r.hero1,
        hero2: r.hero2,
        hero1Wins: r.h1,
        hero2Wins: r.h2,
        draws: r.draws,
        total: r.total,
      },
    });
  }
  await upsertRelations("Hero", "MATCHUP_WITH", "Hero", edges);

  return { matchups: edges.length, heroes: heroSet.size };
}

async function syncTopHeroEdges(players: PlayerRow[]): Promise<void> {
  // Uses the snapshot already loaded — all Hero nodes exist by now.
  await upsertRelations(
    "Player",
    "USED_HERO",
    "Hero",
    players
      .filter((p) => !!p.topHero)
      .map((p) => ({
        fromId: p.id,
        toId: p.topHero!,
        properties: { isTopHero: true, matches: p.topHeroMatches ?? 0 },
      })),
  );
}

async function syncArticles(): Promise<number> {
  const db = getAdminDb();
  const snap = await db
    .collection("articles")
    .where("status", "==", "published")
    .get();
  let count = 0;
  for (const doc of snap.docs) {
    const data = doc.data();
    await upsertNodes("Article", [
      {
        id: doc.id,
        properties: {
          slug: data.slug ?? doc.id,
          title: data.title ?? "",
          excerpt: data.excerpt ?? "",
          authorUid: data.authorUid ?? "",
          publishedAt: data.publishedAt ?? data.createdAt ?? "",
          readingMinutes: data.readingMinutes ?? 0,
          viewCount: data.viewCount ?? 0,
        },
      },
    ]);
    if (data.authorUid) {
      // Best-effort author edge — author may not be in leaderboard yet.
      try {
        await upsertRelation("Article", doc.id, "WRITTEN_BY", "Player", data.authorUid, {});
      } catch {
        // ignore — Player node may not exist for non-public authors
      }
    }
    if (Array.isArray(data.heroTags)) {
      // Do NOT upsert a Hero from a raw tag — heroTags can contain nav/slug
      // junk ("fabstats", "guide") that would mint bogus Hero nodes.
      // upsertRelations MATCHes (doesn't create) the Hero, so this only links
      // to real heroes already created by syncMatchups (which runs first);
      // junk tags match nothing and are silently dropped.
      await upsertRelations(
        "Article",
        "MENTIONS_HERO",
        "Hero",
        (data.heroTags as string[]).map((hero) => ({ fromId: doc.id, toId: hero })),
      );
    }
    count++;
  }
  return count;
}

const handler = async (): Promise<Response> => {
  const started = Date.now();
  const stats: SyncStats = {
    players: 0, heroes: 0, matchups: 0, articles: 0, errors: 0, durationMs: 0,
  };

  try {
    await ensureSchema();
    console.log("[kg-sync] Schema ensured");

    const players = await loadPlayers();
    const playerResult = await syncPlayers(players);
    await dropAbsentPlayers(players);
    stats.players = playerResult.count;
    console.log(`[kg-sync] Synced ${stats.players} players`);

    const matchupResult = await syncMatchups(playerResult.heroes);
    stats.heroes = matchupResult.heroes;
    stats.matchups = matchupResult.matchups;
    console.log(`[kg-sync] Synced ${stats.heroes} heroes, ${stats.matchups} matchups`);

    await syncTopHeroEdges(players);
    console.log(`[kg-sync] Synced top-hero edges`);

    stats.articles = await syncArticles();
    console.log(`[kg-sync] Synced ${stats.articles} articles`);

    // Persist run record for the admin SEO/health dashboard.
    const db = getAdminDb();
    stats.durationMs = Date.now() - started;
    await db.collection("kg-sync-runs").add({
      ...stats,
      ranAt: new Date().toISOString(),
      ok: true,
    });
  } catch (err) {
    stats.errors++;
    stats.durationMs = Date.now() - started;
    console.error("[kg-sync] Fatal error:", err);
    try {
      await getAdminDb().collection("kg-sync-runs").add({
        ...stats,
        ranAt: new Date().toISOString(),
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } catch {
      // swallow — don't fail the function on a logging failure
    }
    return new Response(JSON.stringify({ ok: false, stats, error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  } finally {
    await closeDriver();
  }

  return new Response(JSON.stringify({ ok: true, stats }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

export default handler;

// Run nightly at 4am UTC — after auto-scrape (6am) would conflict; pick a quieter slot.
export const config: Config = {
  schedule: "0 4 * * *",
};
