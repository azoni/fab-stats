import { deleteField, doc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { addMissingPlacements, syncFeedEventsVisibility } from "./feed";
import { getMatchesByUserId } from "./firestore-storage";
import { syncLeaderboardProfile } from "./leaderboard";
import type { UserProfile } from "@/types";

/**
 * Brings the places that repeat parts of a profile in line with it: the name search, the
 * leaderboard entry and the feed. community-aggregator.mts checks the same places twice a day.
 */
export async function updateProfileCopies(profile: UserProfile, changed: Partial<UserProfile>): Promise<void> {
  const feedChanged = "isPublic" in changed || "hideFromFeed" in changed;

  await Promise.all([
    updateDoc(doc(db, "usernames", profile.username), {
      displayName: profile.isPublic ? profile.displayName : deleteField(),
      searchName: profile.isPublic ? profile.searchName || profile.displayName.toLowerCase() : deleteField(),
    }),
    syncLeaderboardProfile(profile),
    feedChanged && syncFeedEventsVisibility(profile),
  ]);

  if (feedChanged && profile.isPublic && !profile.hideFromFeed) {
    getMatchesByUserId(profile.uid)
      .then((matches) => addMissingPlacements(profile, matches))
      .catch(() => {});
  }
}
