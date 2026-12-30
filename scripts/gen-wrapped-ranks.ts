/**
 * Writes src/lib/generated/wrapped-<year>.json: what all players' years look like next to
 * each other. The Wrapped pack takes its rarities and its "More matches than 80% of
 * players" from it.
 *
 * It reads every player's matches of the year, so it needs the service account, as the other
 * scripts for the whole database do. Only sorted numbers are kept: no names, no ids. Run it
 * once in December, when the year is nearly over, and add the year to COUNTED in
 * lib/wrapped-cards.ts. The pictures in components/wrapped/pictures.ts show the year, too.
 *
 *   npx tsx scripts/gen-wrapped-ranks.ts 2027
 */
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { computeWrappedStats, countPlayed, MIN_WRAPPED_MATCHES, type WrappedStats } from "../src/lib/wrapped";
import { MIN_RANKED_WIN_RATE_MATCHES, type RankedStat, type WrappedRanks } from "../src/lib/wrapped-cards";
import type { MatchRecord } from "../src/types";

const VALUES: Record<RankedStat, (s: WrappedStats) => number | null> = {
  matches: (s) => s.totalMatches,
  events: (s) => s.totalEvents,
  opponents: (s) => s.opponents,
  heroes: (s) => s.heroesPlayed,
  stores: (s) => s.stores,
  streak: (s) => s.longestWinStreak,
  winRate: (s) => (s.totalMatches >= MIN_RANKED_WIN_RATE_MATCHES ? s.record.winRate : null),
  top8s: (s) => s.playoffAppearances.top8,
  finals: (s) => s.playoffAppearances.finals,
  titles: (s) => s.playoffAppearances.titles,
  finish: (s) => s.finishScore,
};

/** The values that equally large parts of the players stay within: 99 of them are percents. */
function cuts(values: number[], steps: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return Array.from({ length: steps - 1 }, (_, i) =>
    Number(sorted[Math.floor(((i + 1) / steps) * sorted.length)].toFixed(1)),
  );
}

export function rankYears(year: number, day: string, players: WrappedStats[]): WrappedRanks {
  const heroes = new Map<string, number[]>();
  for (const s of players) for (const h of s.heroes) heroes.set(h.name, [...(heroes.get(h.name) ?? []), h.matches]);
  return {
    year,
    day,
    players: players.length,
    stats: Object.fromEntries(
      Object.entries(VALUES).map(([stat, value]) => [
        stat,
        cuts(
          players.map(value).filter((v) => v !== null),
          100,
        ),
      ]),
    ) as WrappedRanks["stats"],
    // A hero with fewer than 20 players has no "more than most"
    heroes: Object.fromEntries(
      [...heroes]
        .filter(([, matches]) => matches.length >= 20)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([hero, matches]) => [hero, cuts(matches, matches.length >= 50 ? 50 : 20)]),
    ),
  };
}

async function main() {
  const year = Number(process.argv[2]);
  if (!year) throw new Error("Which year? npx tsx scripts/gen-wrapped-ranks.ts 2027");
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    process.env.FIREBASE_SERVICE_ACCOUNT ||= String(
      Object.values(JSON.parse(execSync("netlify env:get FIREBASE_SERVICE_ACCOUNT --json", { encoding: "utf8" })))[0],
    );
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  } else initializeApp({ projectId: process.env.GCLOUD_PROJECT || "demo-fabstats" });
  const db = getFirestore();

  const everyone = (await db.collection("leaderboard").select("totalMatches").get()).docs.filter(
    (d) => d.get("totalMatches") > 0,
  );
  const players: WrappedStats[] = [];
  const queue = [...everyone];
  await Promise.all(
    Array.from({ length: 32 }, async () => {
      for (let next = queue.pop(); next; next = queue.pop()) {
        const snap = await db
          .collection(`users/${next.id}/matches`)
          .where("date", ">=", `${year}-01-01`)
          .where("date", "<", `${year + 1}-01-01`)
          .get();
        const matches = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
        if (countPlayed(matches) >= MIN_WRAPPED_MATCHES) players.push(computeWrappedStats(matches));
      }
    }),
  );
  if (players.length < 100)
    throw new Error(`Only ${players.length} players have ${MIN_WRAPPED_MATCHES} matches: nothing written`);
  const file = `src/lib/generated/wrapped-${year}.json`;
  writeFileSync(file, JSON.stringify(rankYears(year, new Date().toISOString().slice(0, 10), players)) + "\n");
  console.log(`${file}: ${players.length} players`);
}

if (process.argv[1]?.includes("gen-wrapped-ranks")) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
