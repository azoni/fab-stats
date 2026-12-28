// Wire format of the ready-made community matchup totals, shared by the
// publisher (netlify/functions/matchup-snapshot.mts) and the reader
// (src/lib/hero-matchups.ts). Firebase-free on purpose.
//
//   community/_matchups            { v, through, parts: { <key>: <shards> }, updatedAt }
//   community/_matchups_<key>_<i>  { updatedAt, data: "<JSON array of rows>" }
//
// <key> is a closed month ("2026-11") or "all": every month up to and
// including `through`, added up. Later months are still filling and are read
// from heroMatchups itself.
import type { HeroMatchupDoc } from "@/types";

export const MATCHUP_SNAPSHOT_VERSION = 1;

export interface MatchupManifest {
  v: number;
  through: string;
  parts: Record<string, number>;
  updatedAt: string;
}

type Tally = Pick<HeroMatchupDoc, "hero1Wins" | "hero2Wins" | "draws" | "total">;
type PackedTally = [number, number, number, number];
type Packed = { [key: string]: PackedTally | Packed };
export type MatchupRow = [hero1: string, hero2: string, tally: PackedTally, splits: Packed];

const SPLITS = ["byFormat", "byRated", "byEventType", "byFormatEventType"] as const;

const isTally = (value: object): value is Tally => typeof (value as Tally).total === "number";

function pack(value: object): PackedTally | Packed {
  if (isTally(value)) return [value.hero1Wins || 0, value.hero2Wins || 0, value.draws || 0, value.total];
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v && typeof v === "object")
      .map(([k, v]) => [k, pack(v)]),
  );
}

function unpack(value: PackedTally | Packed): unknown {
  if (!Array.isArray(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v)]));
  const [hero1Wins, hero2Wins, draws, total] = value as PackedTally;
  return { hero1Wins, hero2Wins, draws, total };
}

function add(into: Packed, from: Packed): void {
  for (const [key, value] of Object.entries(from)) {
    const have = into[key];
    if (!have) into[key] = value;
    else if (Array.isArray(have) && Array.isArray(value)) into[key] = have.map((n, i) => n + (value as PackedTally)[i]) as PackedTally;
    else if (!Array.isArray(have) && !Array.isArray(value)) add(have, value);
  }
}

/** One row per hero pair, added up over all the given months. */
export function toMatchupRows(docs: readonly HeroMatchupDoc[]): MatchupRow[] {
  const pairs = new Map<string, Packed>();
  for (const doc of docs) {
    if (!doc.hero1 || !doc.hero2) continue;
    const key = JSON.stringify([doc.hero1, doc.hero2]);
    // Round trip: add() writes into the first month's object.
    const row = JSON.parse(JSON.stringify({
      tally: pack({ ...doc, total: doc.total || 0 }),
      splits: Object.fromEntries(SPLITS.filter((s) => doc[s]).map((s) => [s, pack(doc[s]!)])),
    })) as Packed;
    const have = pairs.get(key);
    if (have) add(have, row);
    else pairs.set(key, row);
  }
  return [...pairs].map(([key, { tally, splits }]) => {
    const [hero1, hero2] = JSON.parse(key) as [string, string];
    return [hero1, hero2, tally as PackedTally, splits as Packed];
  });
}

export function fromMatchupRow([hero1, hero2, tally, splits]: MatchupRow, month: string): HeroMatchupDoc {
  return { hero1, hero2, month, updatedAt: "", ...(unpack(tally) as Tally), ...(unpack(splits) as Partial<HeroMatchupDoc>) };
}
