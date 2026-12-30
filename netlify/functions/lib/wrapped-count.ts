/** Counts the years of all players, for the comparison in their Wrapped packs. */
import { createHash } from "node:crypto";
import type { DocumentSnapshot, Firestore } from "firebase-admin/firestore";
import { computeWrappedStats, countPlayed, getWrappedSeason, MIN_WRAPPED_MATCHES } from "../../../src/lib/wrapped";
import { numbersOf, rankYears, type YearNumbers } from "../../../src/lib/wrapped-ranks";
import type { MatchRecord } from "../../../src/types";
import { packShards } from "./pack-shards";

/** Every player's numbers, by account. No rule opens this collection, so only the server can read it. */
export const YEARS = "wrappedYears";
/** Count up when a number is worked out in another way: then everybody is counted again. */
const RULES = 1;

const DAY_MS = 24 * 60 * 60 * 1000;
/** A scheduled function has 30 seconds in all, and the last players still have to be written down. */
const BUDGET_MS = 14_000;
const AT_ONCE = 16;
/** Players' own clocks date their entries, and some are slow. */
const OVERLAP_MS = 10 * 60 * 1000;

/** These numbers of a player's leaderboard entry change when their matches do. The entry itself is
 *  also written anew when they only look in. */
const TELLING = [
  "totalMatches",
  "totalWins",
  "totalLosses",
  "totalDraws",
  "totalByes",
  "eventsPlayed",
  "longestWinStreak",
  "uniqueHeroes",
  "topHeroMatches",
  "heroCompletionPct",
  "uniqueOpponents",
  "uniqueVenues",
  "totalTop8s",
  "totalFinalists",
  "eloRating",
];
const stateOf = (entry: DocumentSnapshot) =>
  createHash("sha256")
    .update(JSON.stringify(TELLING.map((field) => entry.get(field) ?? null)))
    .digest("base64")
    .slice(0, 8);

/** Null: too few matches in this year */
type Row = [uid: string, state: string, numbers: YearNumbers | null];

interface Progress {
  rules: number;
  shards: number;
  /** Entries that were written later than this are new */
  since: string;
  /** When all players were looked at last */
  allAt: string;
}

interface Step {
  year: string;
  /** Leaderboard entries that were looked at */
  looked: number;
  counted: number;
  /** Accounts that don't exist any more */
  gone: number;
  /** Whoever still has to be counted */
  left: number;
  /** How many the published numbers are about. 0: there was nothing new to publish. */
  players: number;
}

async function countPlayer(db: Firestore, uid: string, year: string): Promise<YearNumbers | null> {
  const snap = await db
    .collection(`users/${uid}/matches`)
    .where("date", ">=", `${year}-01-01`)
    .where("date", "<=", `${year}-12-31`)
    .get();
  const matches = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as MatchRecord);
  try {
    return countPlayed(matches) >= MIN_WRAPPED_MATCHES ? numbersOf(computeWrappedStats(matches)) : null;
  } catch (error) {
    // Matches that can't be counted must not hold up everybody else
    console.warn("[wrapped-ranks] left out one player:", error);
    return null;
  }
}

/**
 * One step: whoever has imported since the last one is counted again. The first steps of a season
 * count everybody, as many as there is time for. Until that's done nothing is published, and the
 * packs compare with the numbers that came with the site. Null: it isn't the season.
 */
export async function countYears(db: Firestore, now = new Date(), budget = BUDGET_MS): Promise<Step | null> {
  const until = Date.now() + budget;
  const year = getWrappedSeason(now);
  if (!year) return null;

  const years = db.collection(YEARS);
  const found = (await years.doc(year).get()).data() as Progress | undefined;
  const before = found?.rules === RULES ? found : undefined;
  const rows = new Map<string, Row>();
  if (before) {
    const shards = Array.from({ length: before.shards }, (_, i) => years.doc(`${year}_${i}`));
    for (const shard of await db.getAll(...shards))
      for (const row of JSON.parse(shard.get("data")) as Row[]) rows.set(row[0], row);
  }

  // All players once a day: then who deleted their account is gone, and nobody is missed whose
  // clock is wrong.
  const all = !before?.allAt || now.getTime() - Date.parse(before.allAt) > DAY_MS;
  const everybody = db.collection("leaderboard");
  const entries = (await (all ? everybody : everybody.where("updatedAt", ">", before.since)).select(...TELLING).get())
    .docs;
  let gone = 0;
  if (all) {
    const there = new Set(entries.map((entry) => entry.id));
    for (const uid of rows.keys()) if (!there.has(uid) && rows.delete(uid)) gone++;
  }

  const due = entries.map((entry) => [entry.id, stateOf(entry)]).filter(([uid, state]) => rows.get(uid)?.[1] !== state);
  let counted = 0;
  let missed = 0;
  const work = async () => {
    while (due.length > 0 && Date.now() < until) {
      const [uid, state] = due.pop()!;
      try {
        rows.set(uid, [uid, state, await countPlayer(db, uid, year)]);
        counted++;
      } catch (error) {
        missed++;
        console.warn("[wrapped-ranks] couldn't read one player:", error);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));

  // The next step looks for the same players again, but only counts those that are still left.
  const left = due.length + missed;
  const done = left === 0;
  const changed = counted + gone > 0;
  const progress: Progress = {
    rules: RULES,
    shards: before?.shards ?? 0,
    since: done ? new Date(now.getTime() - OVERLAP_MS).toISOString() : (before?.since ?? ""),
    allAt: done && all ? now.toISOString() : (before?.allAt ?? ""),
  };
  const result: Step = { year, looked: entries.length, counted, gone, left, players: 0 };
  const batch = db.batch();
  if (changed) {
    const shards = packShards([...rows.values()]);
    shards.forEach((data, i) => batch.set(years.doc(`${year}_${i}`), { data }));
    for (let i = shards.length; i < progress.shards; i++) batch.delete(years.doc(`${year}_${i}`));
    progress.shards = shards.length;
    if (progress.allAt) {
      const players = [...rows.values()].flatMap(([, , numbers]) => (numbers ? [numbers] : []));
      const ranks = rankYears(Number(year), now.toISOString().slice(0, 10), players);
      batch.set(db.doc(`community/_wrapped_${year}`), { data: JSON.stringify(ranks) });
      result.players = players.length;
    }
  }
  batch.set(years.doc(year), progress);
  await batch.commit();
  return result;
}
