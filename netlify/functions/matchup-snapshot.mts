// Publishes ready-made community matchup totals, once a day.
//
// Why:
//   The Matchups page opens on "All time", which made every visitor's browser
//   read all ~14,000 heroMatchups docs (one per hero pair per month, ~55 MB)
//   and add them up. Added up here, the same table is about 1 MB.
//
// Writes the community/_matchups* docs described in
// src/lib/matchup-snapshot-format.ts: every closed month in one, and the last
// 12 closed months on their own. The current month keeps being read live. While
// there is no snapshot, or once it is three days old, pages read heroMatchups
// directly.
//
// Runs hourly but only works when the snapshot is a day old or a month has
// closed, so a new deploy or a new month doesn't wait a day.

import type { Config } from "@netlify/functions";
import { getAdminDb } from "./firebase-admin.ts";
import { packShards } from "./lib/pack-shards.ts";
import { MATCHUP_SNAPSHOT_VERSION, toMatchupRows, type MatchupManifest } from "../../src/lib/matchup-snapshot-format.ts";
import type { HeroMatchupDoc } from "../../src/types/index.ts";

const MONTHS = 12;
const MAX_AGE_MS = 23.5 * 60 * 60 * 1000;

export default async function handler() {
  const now = new Date();
  const monthsAgo = (n: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7);
  const through = monthsAgo(1);

  const db = getAdminDb();
  const community = db.collection("community");
  const previous = (await community.doc("_matchups").get()).data() as MatchupManifest | undefined;
  if (
    previous?.v === MATCHUP_SNAPSHOT_VERSION &&
    previous.through === through &&
    now.getTime() - Date.parse(previous.updatedAt) < MAX_AGE_MS
  ) {
    return new Response("Still fresh");
  }

  const snap = await db.collection("heroMatchups").get();
  const closed = snap.docs.map((d) => d.data() as HeroMatchupDoc).filter((d) => !(d.month > through));
  const shards: Record<string, string[]> = { all: packShards(toMatchupRows(closed)) };
  for (let n = 1; n <= MONTHS; n++) {
    const month = monthsAgo(n);
    shards[month] = packShards(toMatchupRows(closed.filter((d) => d.month === month)));
  }

  const manifest: MatchupManifest = {
    v: MATCHUP_SNAPSHOT_VERSION,
    through,
    parts: Object.fromEntries(Object.entries(shards).map(([key, list]) => [key, list.length])),
    updatedAt: now.toISOString(),
  };
  const batch = db.batch();
  // Drop what the last snapshot had and this one doesn't (the 13th month).
  for (const [key, count] of Object.entries(previous?.parts ?? {})) {
    for (let i = manifest.parts[key] ?? 0; i < count; i++) batch.delete(community.doc(`_matchups_${key}_${i}`));
  }
  for (const [key, list] of Object.entries(shards)) {
    list.forEach((data, i) => batch.set(community.doc(`_matchups_${key}_${i}`), { updatedAt: manifest.updatedAt, data }));
  }
  batch.set(community.doc("_matchups"), manifest);
  await batch.commit();

  const result = `${snap.size} docs → ${JSON.stringify(manifest)}`;
  console.log("[matchup-snapshot]", result);
  return new Response(result);
}

// Hourly, offset from the other scheduled functions.
export const config: Config = {
  schedule: "25 * * * *",
};
