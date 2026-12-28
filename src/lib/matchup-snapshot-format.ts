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
import { GameFormat, type HeroMatchupDoc } from "../types/index";
import { EVENT_TYPES } from "./event-classification";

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

const FORMATS: readonly string[] = Object.values(GameFormat);

/** Mistakes in old counts made some parts larger than the whole, by four matches at most. */
const MISCOUNT = 20;

/**
 * A stored doc without what can't be right. Browsers write these counters, and the
 * security rules only follow the totals: a format or an event type counts as long as it
 * exists and isn't larger than the whole.
 */
export function trustedMatchup(doc: HeroMatchupDoc): HeroMatchupDoc {
  const most = (doc.total || 0) + MISCOUNT;
  const fits = (n: unknown) => n === undefined || (typeof n === "number" && Math.abs(n) <= most);
  const isPart = (value: unknown): value is Tally =>
    !!value && isTally(value) && [value.hero1Wins, value.hero2Wins, value.draws, value.total].every(fits);
  const partsOf = (map: Record<string, unknown> | undefined, names: readonly string[]) =>
    map && (Object.fromEntries(names.filter((n) => isPart(map[n])).map((n) => [n, map[n]])) as Record<string, Tally>);
  const { byFormat, byRated, byEventType, byFormatEventType } = doc;
  return {
    ...doc,
    ...(byFormat && { byFormat: partsOf(byFormat, FORMATS) }),
    ...(byRated && { byRated: partsOf(byRated, ["rated", "unrated"]) }),
    ...(byEventType && { byEventType: partsOf(byEventType, EVENT_TYPES) }),
    ...(byFormatEventType && {
      byFormatEventType: Object.fromEntries(
        FORMATS.filter((f) => byFormatEventType[f]).map((f) => [f, partsOf(byFormatEventType[f], EVENT_TYPES)!]),
      ),
    }),
  };
}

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
  for (const stored of docs) {
    const doc = trustedMatchup(stored);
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
