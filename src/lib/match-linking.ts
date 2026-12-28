import { lookupGemId, updateOpponentHeroForUser } from "@/lib/firestore-storage";
import { getMatchesOfPlayer, getPlayerMatches } from "@/lib/player-matches";
import { MAX_PLAYERS_PER_REQUEST } from "@/lib/public-matches";
import { MatchResult, type MatchRecord } from "@/types";

// The hero lookup is imported lazily: this module sits on the root layout's
// import path (AutoSyncRecompute) and the hero table is only consulted inside
// the async review pre-fill, so a static import would put it in every route.
const loadHeroLookup = () => import("@/lib/heroes").then((m) => m.getHeroByName);

const OPPOSITE_RESULT: Record<string, string> = {
  [MatchResult.Win]: MatchResult.Loss,
  [MatchResult.Loss]: MatchResult.Win,
  [MatchResult.Draw]: MatchResult.Draw,
};

/** Group matches by the opponent's GEM ID (matches without one can't be linked). */
function byOpponentGemId<T extends { opponentGemId?: string }>(matches: T[]): Map<string, T[]> {
  const byGemId = new Map<string, T[]>();
  for (const m of matches) {
    if (!m.opponentGemId) continue;
    const list = byGemId.get(m.opponentGemId);
    if (list) list.push(m);
    else byGemId.set(m.opponentGemId, [m]);
  }
  return byGemId;
}

/** An opponent who has an account, with our matches against them */
interface LinkedOpponent<T> {
  uid: string;
  mine: T[];
}

/** Look up which of these opponents have an account, a few at a time. */
async function findOpponents<T>(
  selfUserId: string | null,
  groups: [string, T[]][],
  concurrency: number,
): Promise<LinkedOpponent<T>[]> {
  const found: LinkedOpponent<T>[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < groups.length) {
      const [gemId, mine] = groups[cursor++];
      const uid = await lookupGemId(gemId).catch(() => null);
      if (uid && uid !== selfUserId) found.push({ uid, mine });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, groups.length) }, worker));
  return found;
}

/**
 * Their matches on the days we played them, indexed by matchKey. Only those
 * days: linking an event used to read every opponent's whole career.
 */
async function loadTheirSide<T extends { date: string }>(
  opponents: LinkedOpponent<T>[],
): Promise<Map<string, Map<string, MatchRecord[]>>> {
  const requests = opponents.map(({ uid, mine }) => {
    const dates = mine.map((m) => m.date).sort();
    return { uid, from: dates[0], to: dates[dates.length - 1] };
  });
  const { matches } = await getPlayerMatches(requests);
  const byPlayer = new Map<string, Map<string, MatchRecord[]>>();
  for (const [uid, theirs] of matches) {
    const index = new Map<string, MatchRecord[]>();
    for (const m of theirs) {
      const key = matchKey(m);
      const list = index.get(key);
      if (list) list.push(m);
      else index.set(key, [m]);
    }
    byPlayer.set(uid, index);
  }
  return byPlayer;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Link matches across two players via opponentGemId.
 *
 * For each of the current user's matches that has an opponentGemId:
 *   1. Look up the opponent's userId from the gemIds collection
 *   2. Fetch the opponent's matches
 *   3. Find matching record: same date + same event name + same round + opposite result
 *   4. Exchange hero info: set my opponentHero from their heroPlayed, set their opponentHero from my heroPlayed
 *
 * Returns a summary of what was linked.
 */
export async function linkMatchesWithOpponents(
  userId: string,
  myMatches: MatchRecord[]
): Promise<{ linkedCount: number; heroesReceived: number; heroesShared: number }> {
  const byGemId = byOpponentGemId(myMatches);
  if (byGemId.size === 0) return { linkedCount: 0, heroesReceived: 0, heroesShared: 0 };

  let linkedCount = 0;
  let heroesReceived = 0;
  let heroesShared = 0;

  const opponents = await findOpponents(userId, [...byGemId], 6);
  for (const group of chunk(opponents, MAX_PLAYERS_PER_REQUEST)) {
    // Opponents with a private profile are missing here
    const theirSide = await loadTheirSide(group).catch(() => new Map<string, Map<string, MatchRecord[]>>());

    for (const { uid: opponentUserId, mine } of group) {
      const oppIndex = theirSide.get(opponentUserId);
      if (!oppIndex) continue;

      // Match each of our matches against the opponent's
      for (const myMatch of mine) {
        const candidates = oppIndex.get(matchKey(myMatch)) || [];

        // Find the match with opposite result
        const linked = candidates.find(
          (om) => om.result === OPPOSITE_RESULT[myMatch.result]
        );
        if (!linked) continue;

        linkedCount++;

        // Share hero info: set their opponentHero from my heroPlayed
        const myHero = myMatch.heroPlayed;
        if (myHero && myHero !== "Unknown" && (!linked.opponentHero || linked.opponentHero === "Unknown")) {
          try {
            await updateOpponentHeroForUser(opponentUserId, linked.id, myHero);
            heroesShared++;
          } catch {
            // Cross-user write may fail if rules don't allow — skip
          }
        }

        // Receive hero info: set my opponentHero from their heroPlayed
        const theirHero = linked.heroPlayed;
        if (theirHero && theirHero !== "Unknown" && (!myMatch.opponentHero || myMatch.opponentHero === "Unknown")) {
          try {
            await updateOpponentHeroForUser(userId, myMatch.id, theirHero);
            heroesReceived++;
          } catch {
            // Skip on failure
          }
        }
      }
    }
  }

  return { linkedCount, heroesReceived, heroesShared };
}

/**
 * After a hero edit, propagate the change to the linked opponent's match.
 * Looks up the opponent via opponentGemId, finds the matching record,
 * and sets their opponentHero to the new hero value.
 */
export async function propagateHeroToOpponent(
  userId: string,
  match: MatchRecord,
  newHero: string
): Promise<void> {
  if (!match.opponentGemId) return;
  if (!newHero || newHero === "Unknown") return;

  const opponentUserId = await lookupGemId(match.opponentGemId);
  if (!opponentUserId || opponentUserId === userId) return;

  const linked = await findLinkedMatch(opponentUserId, match);
  if (!linked) return;

  try {
    await updateOpponentHeroForUser(opponentUserId, linked.id, newHero);
  } catch {
    // Cross-user write failed — skip silently
  }
}

/** The opponent's record of the same match, if their profile is open and they logged it. */
export async function findLinkedMatch(opponentUserId: string, match: MatchRecord): Promise<MatchRecord | undefined> {
  const theirs = await getMatchesOfPlayer({ uid: opponentUserId, from: match.date, to: match.date }).catch(
    () => [] as MatchRecord[]
  );
  const key = matchKey(match);
  return theirs.find((om) => matchKey(om) === key && om.result === OPPOSITE_RESULT[match.result]);
}

/** Build a lookup key from a match's date + notes: "date|eventName|round".
 *  Accepts the minimal shape so import drafts (no id yet) can reuse it. */
function matchKey(m: { date: string; notes?: string }): string {
  const eventName = m.notes?.split(" | ")[0] || "";
  const round = m.notes?.split(" | ")[1] || "";
  return `${m.date}|${eventName.toLowerCase()}|${round.toLowerCase()}`;
}

/** Minimal per-match shape the review resolver needs. `key` is a caller-owned
 *  stable identifier (e.g. `${origIdx}-${matchIdx}`) echoed back in results. */
export interface ReviewMatchRef {
  key: string;
  date: string;
  notes?: string;
  result: MatchResult | string;
  opponentGemId?: string;
}

/**
 * READ-ONLY pre-fill: for import-review matches that are missing an opponent
 * hero, look up whether the opponent is a FaB Stats user and read the hero
 * they recorded for our shared match. Writes nothing — purely enriches the
 * review UI before import.
 *
 * Designed to never block the preview: the caller runs this in the background
 * and applies results progressively via `onResolved`. Bounded by `maxOpponents`
 * and `concurrency` so a large import can't fan out into thousands of reads.
 * Opponents with private profiles are skipped (same as the post-import linker).
 */
export async function resolveOpponentHeroesForReview(
  selfUserId: string | null,
  matches: ReviewMatchRef[],
  opts?: {
    maxOpponents?: number;
    concurrency?: number;
    onResolved?: (key: string, hero: string) => void;
    signal?: { aborted: boolean };
  },
): Promise<Map<string, string>> {
  const result = new Map<string, string>();

  // Group the missing-hero matches by opponent GEM ID (one lookup per opponent).
  const groups = [...byOpponentGemId(matches)].slice(0, opts?.maxOpponents ?? 60);
  if (groups.length === 0) return result;

  const getHeroByName = await loadHeroLookup();
  const opponents = await findOpponents(selfUserId, groups, opts?.concurrency ?? 6);

  // In groups, so the first heroes show up while the rest still load
  await Promise.all(
    chunk(opponents, MAX_PLAYERS_PER_REQUEST).map(async (group) => {
      if (opts?.signal?.aborted) return;
      const theirSide = await loadTheirSide(group).catch(() => null);
      if (!theirSide || opts?.signal?.aborted) return;

      for (const { uid, mine } of group) {
        const oppIndex = theirSide.get(uid); // missing: private profile
        if (!oppIndex) continue;
        for (const ref of mine) {
          const candidates = oppIndex.get(matchKey(ref)) || [];
          const linked = candidates.find((om) => om.result === OPPOSITE_RESULT[ref.result]);
          const hero = linked?.heroPlayed;
          // Only accept a real, known hero — never "Unknown" or a corrupted name.
          if (!hero || hero === "Unknown" || !getHeroByName(hero)) continue;
          result.set(ref.key, hero);
          if (!opts?.signal?.aborted) opts?.onResolved?.(ref.key, hero);
        }
      }
    }),
  );
  return result;
}
