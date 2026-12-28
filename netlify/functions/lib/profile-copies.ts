/**
 * Other places repeat parts of a profile: the name search, the leaderboard, the feed and
 * the lists of recent visitors. The site changes most of them together with the setting
 * (src/lib/profile-copies.ts). This finds what is still out of step, for example after an
 * interrupted save or from a page that was opened before the change.
 */
import { FieldValue, type Firestore, type QueryDocumentSnapshot, type WriteBatch } from "firebase-admin/firestore";

/** What the copies need from users/{uid}/profile/main. */
export const PROFILE_FIELDS = [
  "displayName", "searchName", "isPublic", "showNameOnProfiles", "hideFromSpotlight", "hideFromGuests", "hideFromFeed",
] as const;

export interface ProfileCopy {
  displayName: string;
  searchName?: string;
  isPublic: boolean;
  showNameOnProfiles?: boolean;
  hideFromSpotlight?: boolean;
  hideFromGuests?: boolean;
  hideFromFeed?: boolean;
}

const MAX_IN = 30; // values one "in" filter takes
const BATCH = 400;

const differs = (data: object, wanted: Record<string, unknown>) =>
  Object.entries(wanted).some(([field, value]) => (data as Record<string, unknown>)[field] !== value);

/**
 * @param usernames every document of usernames, with displayName and searchName
 * @param entries every document of leaderboard, with the fields a profile has too
 * @returns how many of each were corrected
 */
export async function correctProfileCopies(
  db: Firestore,
  profiles: Map<string, ProfileCopy>,
  usernames: QueryDocumentSnapshot[],
  entries: QueryDocumentSnapshot[],
) {
  // Entries without a profile are left over from deleted accounts. Many of them would
  // mean the profiles weren't read, and everybody would be hidden.
  const leftOver = entries.filter((doc) => !profiles.has(doc.id));
  if (leftOver.length > entries.length / 2) throw new Error(`${leftOver.length} of ${entries.length} leaderboard entries have no profile`);

  const names: ((batch: WriteBatch) => void)[] = [];
  for (const doc of usernames) {
    const profile = profiles.get(doc.get("userId"));
    const wanted = {
      displayName: profile?.isPublic ? profile.displayName : undefined,
      searchName: profile?.isPublic ? profile.searchName || profile.displayName.toLowerCase() : undefined,
    };
    if (!differs(doc.data(), wanted)) continue;
    names.push((batch) => batch.update(doc.ref, {
      displayName: wanted.displayName ?? FieldValue.delete(),
      searchName: wanted.searchName ?? FieldValue.delete(),
    }));
  }

  const leaderboard: ((batch: WriteBatch) => void)[] = [];
  const updatedAt = new Date().toISOString(); // the compactor looks for this
  for (const doc of entries) {
    const profile = profiles.get(doc.id);
    const wanted = profile
      ? {
          displayName: profile.displayName,
          isPublic: profile.isPublic,
          showNameOnProfiles: profile.showNameOnProfiles ?? false,
          hideFromSpotlight: profile.hideFromSpotlight ?? false,
          hideFromGuests: profile.hideFromGuests ?? false,
        }
      : { isPublic: false };
    if (differs(doc.data(), wanted)) leaderboard.push((batch) => batch.update(doc.ref, { ...wanted, updatedAt }));
  }

  const notInFeed = [
    ...[...profiles].filter(([, p]) => !p.isPublic || p.hideFromFeed).map(([uid]) => uid),
    ...leftOver.map((doc) => doc.id),
  ];
  const groups = Array.from({ length: Math.ceil(notInFeed.length / MAX_IN) }, (_, i) => notInFeed.slice(i * MAX_IN, (i + 1) * MAX_IN));
  const [visitors, ...feedEvents] = await Promise.all([
    db.collectionGroup("profileVisitors").select().get(),
    ...groups.map((uids) =>
      db.collection("feedEvents").where("userId", "in", uids).where("isPublic", "==", true).select().get(),
    ),
  ]);
  const feed = feedEvents.flatMap((snap) => snap.docs).map((doc) => (batch: WriteBatch) => batch.update(doc.ref, { isPublic: false }));
  // Visits are named after the visitor, and anyone can read them.
  const visits = visitors.docs
    .filter((doc) => !profiles.get(doc.id)?.isPublic || profiles.get(doc.id)?.hideFromGuests)
    .map((doc) => (batch: WriteBatch) => batch.delete(doc.ref));

  const writes = [...names, ...leaderboard, ...feed, ...visits];
  for (let i = 0; i < writes.length; i += BATCH) {
    const batch = db.batch();
    for (const write of writes.slice(i, i + BATCH)) write(batch);
    await batch.commit();
  }
  return { names: names.length, leaderboard: leaderboard.length, feed: feed.length, visits: visits.length };
}
