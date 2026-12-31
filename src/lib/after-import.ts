/**
 * What follows once an import has saved its matches, whichever way they came in: from the
 * import page, or by themselves (gem-update.ts).
 */
import type { User } from "firebase/auth";
import { detectNewAchievements } from "@/lib/achievement-tracking";
import { evaluateAchievements } from "@/lib/achievements";
import { trackImportMethod } from "@/lib/analytics";
import type { BigFinish } from "@/lib/big-finishes";
import { COSMETICS_ENABLED } from "@/lib/cosmetics/flags";
import { reconcileWallet } from "@/lib/cosmetics/wallet-client";
import { createImportFeedEvent, createPlacementFeedEvent } from "@/lib/feed";
import { registerGemId, updateProfile } from "@/lib/firestore-storage";
import { computeH2HForUser } from "@/lib/h2h";
import { updateCommunityHeroMatchups } from "@/lib/hero-matchups";
import { updateLeaderboardEntry } from "@/lib/leaderboard";
import { linkMatchesWithOpponents } from "@/lib/match-linking";
import {
  computeBigFinishes,
  computeEventStats,
  computeHeroStats,
  computeOpponentStats,
  computeOverallStats,
  getEventName,
} from "@/lib/stats";
import type { Achievement, ImportSource, MatchRecord, UserProfile } from "@/types";

function achievementsOf(matches: MatchRecord[]): Achievement[] {
  return evaluateAchievements(
    matches,
    computeOverallStats(matches),
    computeHeroStats(matches),
    computeOpponentStats(matches),
  );
}

/** What was reached at the events of these matches, the biggest first. */
export function resultsAt(events: MatchRecord[], all: MatchRecord[]): BigFinish[] {
  const keys = new Set(events.map((m) => `${getEventName(m)}|${m.date}`));
  return computeBigFinishes(computeEventStats(all)).filter((f) => keys.has(`${f.eventName}|${f.date}`));
}

/** The achievements this import brought. `before` is null if the matches from before couldn't be read. */
export async function newAchievementsIn(
  uid: string,
  before: MatchRecord[] | null,
  after: MatchRecord[],
): Promise<Achievement[]> {
  const had = new Set((before ? achievementsOf(before) : []).map((a) => a.id));
  const earned = achievementsOf(after);
  const fresh = new Set(earned.filter((a) => !had.has(a.id)).map((a) => a.id));
  const unseen = await detectNewAchievements(uid, earned);
  return before ? unseen.filter((a) => fresh.has(a.id)) : [];
}

/**
 * Brings along everything that is worked out from a player's matches: the post in the feed,
 * the leaderboard, their opponents' records, the community's numbers. Nobody waits for it, and
 * one that fails doesn't stop the others.
 */
export function bringAlong({
  user,
  profile,
  count,
  added,
  after,
  toCount,
  results,
  method,
  gemId,
}: {
  user: User;
  profile: UserProfile;
  /** How many matches are new */
  count: number;
  /** The new matches. The heroes in the feed come from them. */
  added: Pick<MatchRecord, "heroPlayed">[];
  /** All matches, with the new ones */
  after: MatchRecord[];
  /** What importMatchesFirestore() returned for the community's numbers */
  toCount: MatchRecord[];
  results: BigFinish[];
  method?: ImportSource;
  /** The player's GEM number, if the import knows it */
  gemId?: string;
}): void {
  if (count > 0) {
    const heroCounts: Record<string, number> = {};
    for (const m of added) {
      if (m.heroPlayed && m.heroPlayed !== "Unknown") heroCounts[m.heroPlayed] = (heroCounts[m.heroPlayed] || 0) + 1;
    }
    const topHeroes = Object.entries(heroCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([hero]) => hero);
    createImportFeedEvent(profile, count, topHeroes, method).catch(() => {});
    trackImportMethod(method || "unknown", count);
  }
  updateLeaderboardEntry(profile, after).catch(() => {});
  // Mint any coins owed for the new matches (idempotent server grant). Silent
  // here — the app-load WalletReconcile surfaces the "+coins" toast.
  if (COSMETICS_ENABLED) reconcileWallet().catch(() => {});

  if (gemId && !profile.gemId) updateProfile(user.uid, { gemId }).catch(() => {});
  // Always register GEM ID in lookup table (covers paste imports where profile.gemId was set via settings)
  const numberToRegister = gemId || profile.gemId;
  if (numberToRegister) registerGemId(user.uid, numberToRegister).catch(() => {});

  // Placement feed events (dedup handled in createPlacementFeedEvent)
  for (const { result, eventName, date, eventType, format } of results) {
    if (result === "day2") continue; // The feed only knows finishes of a cut
    const hero = after.find((m) => getEventName(m) === eventName && m.date === date)?.heroPlayed;
    const finish = { type: result, eventName, eventDate: date, eventType, format };
    createPlacementFeedEvent(profile, finish, hero).catch(() => {});
  }

  // Cross-player match linking + H2H + community matchups
  linkMatchesWithOpponents(user.uid, after).catch(() => {});
  computeH2HForUser(user.uid, after).catch(() => {});
  updateCommunityHeroMatchups(user.uid, toCount).catch(() => {});
}
