/**
 * Removes everything the site keeps about a player ("Delete Account" in Settings).
 *
 * The browser used to do this and could only delete what the rules let a player
 * delete, so leaderboard entries, game results and memberships stayed behind.
 *
 * Safe to repeat: each step looks for what is still there, and what a record
 * leads to (its comments, its pictures) goes before the record. What others can
 * see goes first and the profile last, so after an interruption the player can
 * press the button again.
 *
 * scripts/account-deletion.test.ts fails when firestore.rules has a collection
 * that is listed neither here nor in KEPT.
 */
import {
  FieldPath,
  FieldValue,
  type BulkWriter,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from "firebase-admin/firestore";

const GAMES = [
  "fabdoku", "fabdoku-card", "crossword", "heroguesser", "matchupmania", "trivia", "timeline",
  "connections", "rhinarsrampage", "kayosknockout", "brutebrawl", "ninjacombo", "shadowstrike", "bladedash",
];
const publicStats = (game: string) => `${game.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())}PlayerStats`;

/** Documents named after the player. */
const BY_NAME = ["leaderboard", "kudosCounts", "kudosGivenCounts", "playerBios", "gem-credentials", ...GAMES.map(publicStats)];

/** Documents with the player's id in one of these fields. */
const BY_FIELD: Record<string, string[]> = {
  feedEvents: ["userId"],
  kudos: ["giverId", "recipientId"],
  h2h: ["p1", "p2"],
  teamInvites: ["inviterUid", "targetUid"],
  groupInvites: ["inviterUid", "targetUid"],
  leagueInvites: ["inviterUid", "targetUid"],
  tierLists: ["ownerUid"],
  adminActivity: ["uid"],
  discordLinks: ["fabstatsUid"],
  wrappedLinks: ["uid"],
  ...Object.fromEntries(GAMES.map((game) => [`${game}-results`, ["uid"]])),
};

/** Released last, so that nobody takes the name while the deletion is under way. */
const RESERVED = ["usernames", "gemIds"];

/** Collections inside other people's records whose documents are named after the player. */
const NAMED_INSIDE = ["favorites", "profileVisitors", "votes", "reactions", "joinRequests"];

/** Fields of a notification that say who it is about. */
const NOTIFICATION_FROM = [
  "commentAuthorUid", "requesterUid", "senderUid", "friendRequestFromUid", "kudosGiverUid", "reacterUid",
  "teamInviteFromUid", "groupInviteFromUid", "leagueInviteFromUid",
];

interface ClubKind {
  owner: string;
  ownerRole: string;
  names: string;
  nameField: string;
  invites: string;
  idField: string;
  images: string[];
}

const CLUBS: Record<string, ClubKind> = {
  teams: {
    owner: "ownerUid", ownerRole: "owner", names: "teamnames", nameField: "nameLower",
    invites: "teamInvites", idField: "teamId", images: ["team-images/icons", "team-images/backgrounds"],
  },
  groups: {
    owner: "ownerUid", ownerRole: "owner", names: "groupnames", nameField: "nameLower",
    invites: "groupInvites", idField: "groupId", images: ["group-images/icons"],
  },
  leagues: {
    owner: "organizerUid", ownerRole: "organizer", names: "leaguenames", nameField: "slug",
    invites: "leagueInvites", idField: "leagueId", images: ["league-images/icons", "league-images/banners"],
  },
};

/** Everything this file takes care of, for the test. */
export const HANDLED = new Set([
  "users", "friendships", "conversations", "articles", "matchThreads", "eventWalls", "polls", "admin", "analytics",
  ...BY_NAME, ...Object.keys(BY_FIELD), ...RESERVED, ...Object.keys(CLUBS), ...Object.values(CLUBS).map((c) => c.names),
]);

/** What stays when a player leaves, and why. */
export const KEPT: Record<string, string> = {
  feedback: "kept to improve the site, as the privacy page says",
  heroMatchups: "numbers without names",
  "fabdoku-picks": "numbers without names",
  "fabdoku-card-picks": "numbers without names",
  storeAggregates: "rebuilt from the leaderboard every few hours",
  community: "rebuilt from the leaderboard every few hours",
  profileBackgroundCatalog: "site content",
  cosmeticCatalog: "site content",
  "sitemap-decklists": "public tournament results",
  "sitemap-meta": "public tournament results",
  "coverage-matches": "public tournament results",
  "coverage-events": "public tournament results",
  "coverage-matchup-summaries": "public tournament results",
  "historical-events": "public tournament results",
  seoAudits: "job log",
  webVitals: "job log",
  "kg-sync-runs": "job log",
  "meta-article-runs": "job log",
  "backup-runs": "job log",
};

export interface LeavingPlayer {
  uid: string;
  email: string | null;
}

/** Deletes every stored file whose path starts with the given text. */
export type RemoveFiles = (prefix: string) => Promise<void>;

/** The member who takes over: admins first, then whoever joined first. */
export function nextOwner(members: { id: string; role?: string; joinedAt?: string }[], adminUids: string[] = []): string | undefined {
  const rank = (m: { id: string; role?: string }) => (m.role === "admin" || adminUids.includes(m.id) ? 0 : 1);
  return [...members].sort((a, b) => rank(a) - rank(b) || (a.joinedAt ?? "").localeCompare(b.joinedAt ?? ""))[0]?.id;
}

async function leaveClub(db: Firestore, writer: BulkWriter, club: DocumentReference, uid: string, removeFiles: RemoveFiles) {
  const kind = CLUBS[club.parent.id];
  if (!kind) return;
  const [snap, all] = await Promise.all([club.get(), club.collection("members").get()]);
  const data = snap.data();
  const owned = data?.[kind.owner] === uid;
  let others = all.docs.filter((m) => m.id !== uid);
  if (owned && others.length > 0) {
    // Accounts deleted before this file existed are still listed, and can't take over
    const accounts = await db.getAll(...others.map((m) => db.doc(`users/${m.id}/profile/main`)));
    others = others.filter((_, i) => accounts[i].exists);
  }

  if (data && owned && others.length === 0) {
    for (const folder of kind.images) await removeFiles(`${folder}/${club.id}/`);
    const invites = await db.collection(kind.invites).where(kind.idField, "==", club.id).select().get();
    invites.docs.forEach((d) => void writer.delete(d.ref));
    // Founding that stopped halfway leaves an empty club; its address went to the next attempt
    const address = data[kind.nameField] && (await db.collection(kind.names).doc(data[kind.nameField]).get());
    if (address && address.get(kind.idField) === club.id) void writer.delete(address.ref);
    await db.recursiveDelete(club, writer);
    return;
  }

  // All at once: a run that stops here must not leave two owners behind
  const batch = db.batch();
  const update: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (all.docs.some((m) => m.id === uid)) {
    batch.delete(club.collection("members").doc(uid));
    update.memberCount = FieldValue.increment(-1);
  }
  if (data) {
    const leaving = [uid];
    if (owned) {
      const heir = nextOwner(others.map((m) => ({ id: m.id, ...m.data() })), data.adminUids);
      const member = others.find((m) => m.id === heir)!;
      batch.update(member.ref, { role: kind.ownerRole });
      update[kind.owner] = member.id;
      if ("organizerName" in data) update.organizerName = member.get("displayName") ?? "";
      leaving.push(member.id); // the owner isn't listed among the admins
    }
    if (data.adminUids) update.adminUids = FieldValue.arrayRemove(...leaving);
    batch.update(club, update);
  }
  await batch.commit();
}

/** League tables hold names: the live one loses the row, past seasons keep it without the name. */
async function leaveTables(db: Firestore, writer: BulkWriter, uid: string) {
  const [tables, seasons] = await Promise.all([db.collectionGroup("standings").get(), db.collectionGroup("seasons").get()]);
  const rows = (d: DocumentSnapshot) => (d.get("entries") ?? []) as { uid?: string }[];
  for (const d of [...tables.docs, ...seasons.docs]) {
    if (!rows(d).some((r) => r.uid === uid)) continue;
    const entries =
      d.ref.parent.id === "standings"
        ? rows(d).filter((r) => r.uid !== uid)
        : rows(d).map((r) => {
            if (r.uid !== uid) return r;
            const row: Record<string, unknown> = { ...r, username: "", displayName: "Former player" };
            delete row.photoUrl;
            return row;
          });
    void writer.update(d.ref, { entries });
  }
}

/** Comments, favorites, notifications and the like in other people's records, and
 *  all comments on posts in `gone`. There are a few thousand of them in all, so
 *  they are read here instead of adding an index for each. */
async function leaveOthersRecords(db: Firestore, writer: BulkWriter, uid: string, gone: Set<string>) {
  const [named, notifications, comments, threads] = await Promise.all([
    Promise.all(NAMED_INSIDE.map((name) => db.collectionGroup(name).select().get())),
    db.collectionGroup("notifications").select(...NOTIFICATION_FROM).get(),
    db.collectionGroup("comments").select("authorUid").get(),
    db.collection("matchThreads").where("participants", "array-contains", uid).select().get(),
  ]);
  for (const snap of named) for (const d of snap.docs) if (d.id === uid) void writer.delete(d.ref);
  for (const d of notifications.docs) if (Object.values(d.data()).includes(uid)) void writer.delete(d.ref);
  for (const d of threads.docs) void writer.update(d.ref, { participants: FieldValue.arrayRemove(uid) });

  const removed = new Map<string, number>(); // comments per post that stays
  for (const d of comments.docs) {
    const post = d.ref.parent.parent!.path;
    if (gone.has(post)) void writer.delete(d.ref);
    else if (d.get("authorUid") === uid) {
      void writer.delete(d.ref);
      removed.set(post, (removed.get(post) ?? 0) + 1);
    }
  }
  if (removed.size === 0) return;
  for (const post of await db.getAll(...[...removed.keys()].map((path) => db.doc(path)))) {
    const count = post.get("commentCount");
    if (typeof count === "number") void writer.update(post.ref, { commentCount: Math.max(0, count - removed.get(post.ref.path)!) });
  }
}

export async function deleteAccountData(db: Firestore, { uid, email }: LeavingPlayer, removeFiles: RemoveFiles): Promise<void> {
  const writer = db.bulkWriter({ throttling: { initialOpsPerSecond: 1000, maxOpsPerSecond: 5000 } });
  let failed: Error | undefined;
  writer.onWriteError((error) => {
    if (error.failedAttempts < 5) return true;
    failed ??= error;
    return false;
  });
  const settled = async () => {
    await writer.flush();
    if (failed) throw failed;
  };
  const home = db.collection("users").doc(uid);
  const existed = (await home.collection("profile").doc("main").get()).exists;

  // 1. What others see, and the GEM sign-in that would import new matches
  for (const name of BY_NAME) void writer.delete(db.collection(name).doc(uid));
  const found = await Promise.all(
    Object.entries(BY_FIELD).flatMap(([name, fields]) => fields.map((field) => db.collection(name).where(field, "==", uid).select().get()))
  );
  const gone = new Set(found.flatMap((snap) => snap.docs.map((d) => d.ref.path)));
  await leaveOthersRecords(db, writer, uid, gone);
  await settled();
  for (const path of gone) void writer.delete(db.doc(path));
  await settled();

  // 2. Teams, groups and leagues, and everything shared with one other person
  const [memberships, ...owned] = await Promise.all([
    db.collectionGroup("members").where("uid", "==", uid).select().get(),
    ...Object.entries(CLUBS).map(([name, kind]) => db.collection(name).where(kind.owner, "==", uid).select().get()),
  ]);
  const clubs = new Set([...memberships.docs.map((m) => m.ref.parent.parent!.path), ...owned.flatMap((snap) => snap.docs.map((d) => d.ref.path))]);
  for (const path of clubs) await leaveClub(db, writer, db.doc(path), uid, removeFiles);
  await leaveTables(db, writer, uid);

  const [friendships, conversations, articles, questions, questionDays, subscriptions] = await Promise.all([
    db.collection("friendships").where("participants", "array-contains", uid).select().get(),
    db.collection("conversations").where("participants", "array-contains", uid).select().get(),
    db.collection("articles").where("authorUid", "==", uid).select().get(),
    email ? db.collection("aiTraces").where("email", "==", email).select().get() : null,
    db.collection("aiUserDaily").where(FieldPath.documentId(), ">=", `${uid}_`).where(FieldPath.documentId(), "<", `${uid}_~`).select().get(),
    db.collection("weeklyArmory").get(),
  ]);
  for (const d of [...friendships.docs, ...(questions?.docs ?? []), ...questionDays.docs]) void writer.delete(d.ref);
  for (const d of [...conversations.docs, ...articles.docs]) await db.recursiveDelete(d.ref, writer);
  for (const d of subscriptions.docs) {
    for (const [id, sub] of Object.entries((d.get("subscribers") ?? {}) as Record<string, { fabstatsUid?: string }>)) {
      if (sub.fabstatsUid === uid) void writer.update(d.ref, new FieldPath("subscribers", id), FieldValue.delete());
    }
  }
  for (const path of ["admin/badges", "analytics/userVisits", "analytics/userLastVisit"]) {
    void writer.set(db.doc(path), { [uid]: FieldValue.delete() }, { merge: true });
  }
  await removeFiles(`profile-photos/${uid}/`);
  await removeFiles(`article-images/${uid}/`);
  await settled();

  // 3. The player's own records, the largest part; the profile and the names go last
  for (const own of await home.listCollections()) {
    if (own.id !== "profile") await db.recursiveDelete(own, writer);
  }
  await settled();
  for (const name of RESERVED) {
    (await db.collection(name).where("userId", "==", uid).select().get()).docs.forEach((d) => void writer.delete(d.ref));
  }
  await db.recursiveDelete(home, writer);
  if (existed) void writer.set(db.doc("admin/stats"), { deletedAccounts: FieldValue.increment(1) }, { merge: true });
  await writer.close();
  if (failed) throw failed;
}
