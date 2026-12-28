import {
  collection,
  collectionGroup,
  doc,
  documentId,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  increment,
  writeBatch,
  limit,
  orderBy,
  arrayUnion,
  arrayRemove,
  deleteField,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { containsProfanity } from "./profanity-filter";
import { getStoreAliases, buildAliasIndex, groupForSlug } from "./store-aliases";
import type { League, LeagueMember, LeagueJoinRequest, LeagueInvite, LeagueScoringRules, LeagueSession, LeagueSeasonArchive, UserProfile } from "@/types";

/** Archived past seasons for a league (leagues/{id}/seasons/{seasonId}). */
export function leagueSeasonsCollection(leagueId: string) {
  return collection(db, "leagues", leagueId, "seasons");
}

/** Past (archived) seasons of a league, newest first. Each carries its final standings. */
export async function listLeagueSeasons(leagueId: string): Promise<LeagueSeasonArchive[]> {
  const snap = await getDocs(query(leagueSeasonsCollection(leagueId), orderBy("seasonNumber", "desc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as LeagueSeasonArchive);
}

/** Drop malformed/duplicate sessions and normalize to {storeSlug, date}. */
export function cleanLeagueSessions(sessions: LeagueSession[] | undefined): LeagueSession[] {
  if (!sessions) return [];
  const seen = new Set<string>();
  const out: LeagueSession[] = [];
  for (const s of sessions) {
    if (!s || !s.storeSlug || !/^\d{4}-\d{2}-\d{2}$/.test(s.date || "")) continue;
    const key = `${s.storeSlug}|${s.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ storeSlug: s.storeSlug, date: s.date });
  }
  return out;
}

/** Derive the flat storeSlugs + inclusive date window from a schedule so legacy
 *  consumers (store picker, windowed reads, status gating) stay consistent. */
export function deriveFromSessions(sessions: LeagueSession[]): { storeSlugs: string[]; startDate: string; endDate: string } | null {
  if (sessions.length === 0) return null;
  const storeSlugs = Array.from(new Set(sessions.map((s) => s.storeSlug)));
  const dates = sessions.map((s) => s.date).sort();
  return { storeSlugs, startDate: dates[0], endDate: dates[dates.length - 1] };
}

function leaguesCollection() {
  return collection(db, "leagues");
}

function leagueMembersCollection(leagueId: string) {
  return collection(db, "leagues", leagueId, "members");
}

function leagueJoinRequestsCollection(leagueId: string) {
  return collection(db, "leagues", leagueId, "joinRequests");
}

/** A league requires organizer approval unless it explicitly opts into open join.
 *  Legacy leagues with no joinPolicy are treated as approval-required. */
export function leagueRequiresApproval(league: Pick<League, "joinPolicy">): boolean {
  return league.joinPolicy !== "open";
}

/** All league IDs the user belongs to (organizer or player). One collection-group
 *  read over `members` — members subcollections are public-readable, and the
 *  collection-group query is authorized by the /{path=**}/members rule. */
export async function getMyLeagueIds(uid: string): Promise<Set<string>> {
  const ids = new Set<string>();
  const snap = await getDocs(query(collectionGroup(db, "members"), where("uid", "==", uid)));
  for (const d of snap.docs) {
    const leagueDoc = d.ref.parent.parent; // e.g. leagues/{id} (or teams/groups)
    if (leagueDoc?.parent.id === "leagues") ids.add(leagueDoc.id);
  }
  return ids;
}

/** Set (or clear, pass null) the league the user "wears" as a badge next to their
 *  name. Denormalizes onto future feed events + the next leaderboard write. You can
 *  only wear a league you belong to (so the badge can't be used to fake membership). */
export async function setPrimaryLeague(uid: string, leagueId: string | null): Promise<void> {
  if (leagueId) {
    const memberDoc = await getDoc(doc(leagueMembersCollection(leagueId), uid));
    if (!memberDoc.exists()) throw new Error("You must be a member of the league to wear its badge.");
  }
  await updateDoc(doc(db, "users", uid, "profile", "main"), {
    primaryLeagueId: leagueId ?? deleteField(),
  });
}

/** Fetch league docs by id (chunked into `in` queries of 10). Used for the
 *  "My leagues" list so it isn't limited by getAllLeagues()'s newest-100 cap. */
export async function getLeaguesByIds(ids: string[]): Promise<League[]> {
  if (ids.length === 0) return [];
  const out: League[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const snap = await getDocs(query(leaguesCollection(), where(documentId(), "in", chunk)));
    for (const d of snap.docs) out.push(d.data() as League);
  }
  return out;
}

/** A league's address from its name: plain letters and numbers, at most 50 characters. */
export function slugifyLeague(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 50)
    .replace(/-$/, "");
}

/** A free address for a new league. The form doesn't ask for one, so a name that is
 *  taken gets a number, and a name without Latin letters gets part of the league's id. */
async function freeLeagueSlug(name: string, leagueId: string): Promise<string> {
  const base = slugifyLeague(name);
  if (base.length >= 2) {
    for (const slug of [base, `${base}-2`, `${base}-3`, `${base}-4`, `${base}-5`]) {
      const taken = await getDoc(doc(db, "leaguenames", slug));
      if (!taken.exists()) return slug;
    }
  }
  return `league-${leagueId.slice(0, 10).toLowerCase()}`;
}

export const DEFAULT_SCORING_RULES: LeagueScoringRules = {
  pointsPerWin: 3,
  pointsPerLoss: 1,
  pointsPerDraw: 1,
  pointsPerMatch: 0,
  eligibleEventTypes: ["Armory"],
};

// ── CRUD ──

export async function createLeague(
  profile: UserProfile,
  opts: {
    name: string;
    description?: string;
    city?: string;
    region?: string;
    country?: string;
    startDate: string;
    endDate: string;
    storeSlugs: string[];
    /** Display names for free-typed stores not in the auto-directory, keyed by slug. */
    storeNames?: Record<string, string>;
    /** Optional per-store date schedule; when set, storeSlugs/startDate/endDate
     *  are derived from it for consistency. */
    sessions?: LeagueSession[];
    scoringRules?: LeagueScoringRules;
    accentColor?: string;
    joinPolicy?: "open" | "approval";
  },
): Promise<string> {
  const trimmedName = opts.name.trim();
  // A schedule supersedes the flat store list + window: derive them so the rest
  // of validation/persistence (and every legacy consumer) stays consistent.
  const cleanedSessions = cleanLeagueSessions(opts.sessions);
  if (cleanedSessions.length > 0) {
    const d = deriveFromSessions(cleanedSessions)!;
    opts.storeSlugs = d.storeSlugs;
    opts.startDate = d.startDate;
    opts.endDate = d.endDate;
  }
  if (!trimmedName || trimmedName.length > 80) {
    throw new Error("League name must be 1-80 characters.");
  }
  if (containsProfanity(trimmedName)) {
    throw new Error("League name contains inappropriate language.");
  }
  if (opts.description && opts.description.length > 1000) {
    throw new Error("Description must be 1000 characters or less.");
  }
  if (opts.description && containsProfanity(opts.description)) {
    throw new Error("Description contains inappropriate language.");
  }
  if (!opts.startDate || !opts.endDate) {
    throw new Error("Start date and end date are required.");
  }
  if (opts.startDate > opts.endDate) {
    throw new Error("End date must be after start date.");
  }
  if (!opts.storeSlugs || opts.storeSlugs.length === 0) {
    throw new Error("Add at least one store to the league.");
  }
  // De-dupe and ensure slug shape
  opts.storeSlugs = Array.from(new Set(opts.storeSlugs.filter(Boolean)));


  const now = new Date().toISOString();
  const leagueRef = doc(leaguesCollection());
  const leagueId = leagueRef.id;
  const slug = await freeLeagueSlug(trimmedName, leagueId);

  const scoringRules: LeagueScoringRules = opts.scoringRules || DEFAULT_SCORING_RULES;

  const leagueData: Record<string, unknown> = {
    id: leagueId,
    name: trimmedName,
    slug,
    organizerUid: profile.uid,
    organizerName: profile.displayName,
    startDate: opts.startDate,
    endDate: opts.endDate,
    storeSlugs: opts.storeSlugs,
    scoringRules,
    status: "active",
    joinPolicy: opts.joinPolicy === "open" ? "open" : "approval",
    memberCount: 1,
    createdAt: now,
    updatedAt: now,
  };
  if (opts.description) leagueData.description = opts.description;
  if (opts.city) leagueData.city = opts.city.trim();
  if (opts.region) leagueData.region = opts.region.trim();
  if (opts.country) leagueData.country = opts.country.trim();
  if (opts.accentColor) leagueData.accentColor = opts.accentColor;
  // Only persist display names for stores still in the slug list (free-typed ones).
  if (opts.storeNames) {
    const pruned: Record<string, string> = {};
    for (const s of opts.storeSlugs) if (opts.storeNames[s]) pruned[s] = opts.storeNames[s];
    if (Object.keys(pruned).length) leagueData.storeNames = pruned;
  }
  if (cleanedSessions.length > 0) leagueData.sessions = cleanedSessions;

  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "organizer",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  await setDoc(leagueRef, leagueData);

  const batch = writeBatch(db);
  batch.set(doc(leagueMembersCollection(leagueId), profile.uid), memberData);
  batch.set(doc(db, "leaguenames", slug), { leagueId, name: trimmedName });
  await batch.commit();

  return leagueId;
}

export async function updateLeague(
  leagueId: string,
  updates: Partial<
    Pick<
      League,
      | "name"
      | "description"
      | "city"
      | "region"
      | "country"
      | "startDate"
      | "endDate"
      | "storeSlugs"
      | "storeNames"
      | "sessions"
      | "scoringRules"
      | "status"
      | "accentColor"
      | "joinPolicy"
      | "seasonNumber"
      | "seasonName"
    >
  >,
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed || trimmed.length > 80) throw new Error("League name must be 1-80 characters.");
    if (containsProfanity(trimmed)) throw new Error("League name contains inappropriate language.");
    updateData.name = trimmed;
  }
  if (updates.description !== undefined) {
    if (updates.description.length > 1000) {
      throw new Error("Description must be 1000 characters or less.");
    }
    if (updates.description && containsProfanity(updates.description)) {
      throw new Error("Description contains inappropriate language.");
    }
    updateData.description = updates.description;
  }
  if (updates.city !== undefined) updateData.city = updates.city.trim();
  if (updates.region !== undefined) updateData.region = updates.region.trim();
  if (updates.country !== undefined) updateData.country = updates.country.trim();
  if (updates.startDate !== undefined) updateData.startDate = updates.startDate;
  if (updates.endDate !== undefined) updateData.endDate = updates.endDate;
  if (updates.storeSlugs !== undefined) {
    // Never let an edit leave a league with zero stores — that silently makes
    // every match ineligible and zeroes all standings. Mirrors createLeague.
    const cleaned = Array.from(new Set(updates.storeSlugs.filter(Boolean)));
    if (cleaned.length === 0) throw new Error("A league must have at least one store.");
    updateData.storeSlugs = cleaned;
  }
  if (updates.storeNames !== undefined) updateData.storeNames = updates.storeNames;
  if (updates.scoringRules !== undefined) updateData.scoringRules = updates.scoringRules;
  if (updates.status !== undefined) updateData.status = updates.status;
  if (updates.accentColor !== undefined) updateData.accentColor = updates.accentColor;
  if (updates.joinPolicy !== undefined) updateData.joinPolicy = updates.joinPolicy === "open" ? "open" : "approval";
  if (updates.seasonNumber !== undefined) updateData.seasonNumber = updates.seasonNumber;
  if (updates.seasonName !== undefined) updateData.seasonName = updates.seasonName;
  // A schedule supersedes the flat store list + window; derive & override them so
  // legacy consumers stay consistent. Clearing it (empty) falls back to the window.
  if (updates.sessions !== undefined) {
    const cleaned = cleanLeagueSessions(updates.sessions);
    if (cleaned.length > 0) {
      const d = deriveFromSessions(cleaned)!;
      updateData.sessions = cleaned;
      updateData.storeSlugs = d.storeSlugs;
      updateData.startDate = d.startDate;
      updateData.endDate = d.endDate;
    } else {
      updateData.sessions = deleteField();
    }
  }

  if (
    updateData.startDate &&
    updateData.endDate &&
    (updateData.startDate as string) > (updateData.endDate as string)
  ) {
    throw new Error("End date must be after start date.");
  }

  await updateDoc(doc(db, "leagues", leagueId), updateData);
}

export async function addStoreToLeague(leagueId: string, storeSlug: string): Promise<void> {
  await updateDoc(doc(db, "leagues", leagueId), {
    storeSlugs: arrayUnion(storeSlug),
    updatedAt: new Date().toISOString(),
  });
}

export async function removeStoreFromLeague(leagueId: string, storeSlug: string): Promise<void> {
  await updateDoc(doc(db, "leagues", leagueId), {
    storeSlugs: arrayRemove(storeSlug),
    updatedAt: new Date().toISOString(),
  });
}

export async function disbandLeague(leagueId: string, organizerUid: string): Promise<void> {
  const leagueSnap = await getDoc(doc(db, "leagues", leagueId));
  if (!leagueSnap.exists()) throw new Error("League not found.");
  const league = leagueSnap.data() as League;
  if (league.organizerUid !== organizerUid) {
    throw new Error("Only the organizer can disband the league.");
  }

  const membersSnap = await getDocs(leagueMembersCollection(leagueId));
  const memberDocs = membersSnap.docs;
  for (let i = 0; i < memberDocs.length; i += 450) {
    const chunk = memberDocs.slice(i, i + 450);
    const batch = writeBatch(db);
    chunk.forEach((m) => batch.delete(m.ref));
    if (i === 0) {
      batch.delete(doc(db, "leagues", leagueId));
      batch.delete(doc(db, "leaguenames", league.slug));
      batch.delete(doc(db, "leagues", leagueId, "standings", "current"));
    }
    await batch.commit();
  }

  if (memberDocs.length === 0) {
    const batch = writeBatch(db);
    batch.delete(doc(db, "leagues", leagueId));
    batch.delete(doc(db, "leaguenames", league.slug));
    batch.delete(doc(db, "leagues", leagueId, "standings", "current"));
    await batch.commit();
  }
}

// ── Members (open join) ──

/** Join a league. Open leagues add the member immediately ("joined");
 *  approval leagues create a pending join request instead ("requested"). */
export async function joinLeague(
  league: League,
  profile: UserProfile,
): Promise<"joined" | "requested"> {
  const memberRef = doc(leagueMembersCollection(league.id), profile.uid);
  const existing = await getDoc(memberRef);
  if (existing.exists()) return "joined";

  const now = new Date().toISOString();

  if (leagueRequiresApproval(league)) {
    const reqData: Record<string, unknown> = {
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      requestedAt: now,
    };
    if (profile.photoUrl) reqData.photoUrl = profile.photoUrl;
    await setDoc(doc(leagueJoinRequestsCollection(league.id), profile.uid), reqData);

    // Tell the organizer + co-admins — requests were invisible until a manager
    // happened to open the league page. Best-effort: a notification failure
    // must not undo the request itself.
    try {
      const managerUids = [...new Set([league.organizerUid, ...(league.adminUids ?? [])])].filter(
        (uid) => uid && uid !== profile.uid,
      );
      if (managerUids.length > 0) {
        const notifBatch = writeBatch(db);
        for (const uid of managerUids) {
          const notifData: Record<string, unknown> = {
            type: "leagueJoinRequest",
            leagueId: league.id,
            leagueName: league.name,
            leagueSlug: league.slug,
            requesterUid: profile.uid,
            requesterName: profile.displayName,
            createdAt: now,
            read: false,
          };
          if (league.iconUrl) notifData.leagueIconUrl = league.iconUrl;
          notifBatch.set(doc(collection(db, "users", uid, "notifications")), notifData);
        }
        await notifBatch.commit();
      }
    } catch {
      // Non-blocking.
    }
    return "requested";
  }

  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "player",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  const batch = writeBatch(db);
  batch.set(memberRef, memberData);
  batch.update(doc(db, "leagues", league.id), { memberCount: increment(1), updatedAt: now });
  await batch.commit();
  return "joined";
}

/** Organizer approves a pending request: adds the player, removes the request,
 *  and tells the requester they're in. */
export async function approveJoinRequest(
  league: League,
  request: LeagueJoinRequest,
): Promise<void> {
  const now = new Date().toISOString();
  const memberData: Record<string, unknown> = {
    uid: request.uid,
    username: request.username,
    displayName: request.displayName,
    role: "player",
    joinedAt: now,
  };
  if (request.photoUrl) memberData.photoUrl = request.photoUrl;

  const notifData: Record<string, unknown> = {
    type: "leagueJoinApproved",
    leagueId: league.id,
    leagueName: league.name,
    leagueSlug: league.slug,
    createdAt: now,
    read: false,
  };
  if (league.iconUrl) notifData.leagueIconUrl = league.iconUrl;

  const batch = writeBatch(db);
  batch.set(doc(leagueMembersCollection(league.id), request.uid), memberData);
  batch.delete(doc(leagueJoinRequestsCollection(league.id), request.uid));
  batch.update(doc(db, "leagues", league.id), { memberCount: increment(1), updatedAt: now });
  batch.set(doc(collection(db, "users", request.uid, "notifications")), notifData);
  await batch.commit();
}

/** Organizer rejects, or a requester cancels, a pending join request. */
export async function removeJoinRequest(leagueId: string, uid: string): Promise<void> {
  await deleteDoc(doc(leagueJoinRequestsCollection(leagueId), uid));
}

// ── Invites (organizer/admin → player; mirrors teamInvites) ──

function leagueInvitesCollection() {
  return collection(db, "leagueInvites");
}

/** Deterministic doc id — rules address the invite from the member-create gate. */
export function leagueInviteId(leagueId: string, targetUid: string): string {
  return `${leagueId}_${targetUid}`;
}

export async function sendLeagueInvite(
  league: League,
  inviter: { uid: string; displayName: string },
  targetUid: string,
  targetUsername?: string,
): Promise<void> {
  const inviteId = leagueInviteId(league.id, targetUid);

  const existingMember = await getDoc(doc(leagueMembersCollection(league.id), targetUid));
  if (existingMember.exists()) throw new Error("This player is already in the league.");

  const existing = await getDoc(doc(leagueInvitesCollection(), inviteId));
  if (existing.exists() && existing.data().status === "pending") {
    throw new Error("An invite has already been sent to this player.");
  }

  const now = new Date().toISOString();
  const inviteData: Record<string, unknown> = {
    id: inviteId,
    leagueId: league.id,
    leagueName: league.name,
    leagueSlug: league.slug,
    inviterUid: inviter.uid,
    inviterName: inviter.displayName,
    targetUid,
    status: "pending",
    createdAt: now,
  };
  if (targetUsername) inviteData.targetUsername = targetUsername;

  const notifData: Record<string, unknown> = {
    type: "leagueInvite",
    leagueInviteId: inviteId,
    leagueId: league.id,
    leagueName: league.name,
    leagueSlug: league.slug,
    leagueInviteFromUid: inviter.uid,
    leagueInviteFromName: inviter.displayName,
    createdAt: now,
    read: false,
  };
  if (league.iconUrl) notifData.leagueIconUrl = league.iconUrl;

  const batch = writeBatch(db);
  batch.set(doc(leagueInvitesCollection(), inviteId), inviteData);
  batch.set(doc(collection(db, "users", targetUid, "notifications")), notifData);
  await batch.commit();
}

/** Accept: flips the invite, adds the member, and clears any join request the
 *  player had also filed — one atomic batch (rules read the pre-batch invite). */
export async function acceptLeagueInvite(inviteId: string, profile: UserProfile): Promise<void> {
  const inviteSnap = await getDoc(doc(leagueInvitesCollection(), inviteId));
  if (!inviteSnap.exists()) throw new Error("Invite not found.");
  const invite = inviteSnap.data() as LeagueInvite;
  if (invite.status !== "pending") throw new Error("This invite is no longer pending.");
  if (invite.targetUid !== profile.uid) throw new Error("This invite is not for you.");

  const memberSnap = await getDoc(doc(leagueMembersCollection(invite.leagueId), profile.uid));
  if (memberSnap.exists()) {
    await updateDoc(doc(leagueInvitesCollection(), inviteId), { status: "accepted" });
    return;
  }

  const now = new Date().toISOString();
  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "player",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  const batch = writeBatch(db);
  batch.update(doc(leagueInvitesCollection(), inviteId), { status: "accepted" });
  batch.set(doc(leagueMembersCollection(invite.leagueId), profile.uid), memberData);
  batch.delete(doc(leagueJoinRequestsCollection(invite.leagueId), profile.uid));
  batch.update(doc(db, "leagues", invite.leagueId), { memberCount: increment(1), updatedAt: now });
  await batch.commit();
}

export async function declineLeagueInvite(inviteId: string): Promise<void> {
  await updateDoc(doc(leagueInvitesCollection(), inviteId), { status: "declined" });
}

export async function cancelLeagueInvite(inviteId: string): Promise<void> {
  await deleteDoc(doc(leagueInvitesCollection(), inviteId));
}

/** Pending invites for a league (the manager panel). */
export async function getPendingLeagueInvites(leagueId: string): Promise<LeagueInvite[]> {
  const snap = await getDocs(
    query(leagueInvitesCollection(), where("leagueId", "==", leagueId), where("status", "==", "pending")),
  );
  return snap.docs
    .map((d) => d.data() as LeagueInvite)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** The signed-in user's pending invite to this league, if any. */
export async function getMyLeagueInvite(leagueId: string, uid: string): Promise<LeagueInvite | null> {
  const snap = await getDoc(doc(leagueInvitesCollection(), leagueInviteId(leagueId, uid)));
  if (!snap.exists()) return null;
  const invite = snap.data() as LeagueInvite;
  return invite.status === "pending" ? invite : null;
}

/** Whether the given user currently has a pending join request. */
export async function hasPendingJoinRequest(leagueId: string, uid: string): Promise<boolean> {
  const snap = await getDoc(doc(leagueJoinRequestsCollection(leagueId), uid));
  return snap.exists();
}

export async function getJoinRequests(leagueId: string): Promise<LeagueJoinRequest[]> {
  const snap = await getDocs(leagueJoinRequestsCollection(leagueId));
  return snap.docs
    .map((d) => d.data() as LeagueJoinRequest)
    .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
}

export function subscribeToJoinRequests(
  leagueId: string,
  cb: (requests: LeagueJoinRequest[]) => void,
): Unsubscribe {
  return onSnapshot(leagueJoinRequestsCollection(leagueId), (snap) => {
    cb(
      snap.docs
        .map((d) => d.data() as LeagueJoinRequest)
        .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)),
    );
  });
}

export async function leaveLeague(leagueId: string, uid: string): Promise<void> {
  const memberSnap = await getDoc(doc(leagueMembersCollection(leagueId), uid));
  if (!memberSnap.exists()) throw new Error("You are not in this league.");
  const member = memberSnap.data() as LeagueMember;
  if (member.role === "organizer") {
    throw new Error("The organizer cannot leave. Transfer organizer role or disband the league.");
  }
  const league = await getLeague(leagueId);
  if (league && (league.adminUids || []).includes(uid)) {
    throw new Error("Admins can't leave while holding the role — ask the owner to remove your admin role first.");
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.delete(doc(leagueMembersCollection(leagueId), uid));
  batch.update(doc(db, "leagues", leagueId), { memberCount: increment(-1), updatedAt: now });
  await batch.commit();

  // Stop wearing this league's badge if it was the worn one (best-effort self-write).
  try {
    const profRef = doc(db, "users", uid, "profile", "main");
    const profSnap = await getDoc(profRef);
    if (profSnap.exists() && profSnap.data().primaryLeagueId === leagueId) {
      await updateDoc(profRef, { primaryLeagueId: deleteField() });
    }
  } catch { /* best-effort */ }
}

export async function kickLeagueMember(
  leagueId: string,
  actorUid: string,
  targetUid: string,
  isSiteAdmin = false,
): Promise<void> {
  const league = await getLeague(leagueId);
  if (!league) throw new Error("League not found.");
  const admins = league.adminUids || [];
  // Owner-level = the league owner OR a site admin (super-admin over any league).
  const isOwnerLevel = league.organizerUid === actorUid || isSiteAdmin;
  const isCoAdmin = admins.includes(actorUid);
  if (!isOwnerLevel && !isCoAdmin) throw new Error("Only league managers can remove members.");
  if (targetUid === league.organizerUid) throw new Error("The league owner can't be removed.");
  // A co-admin can only remove regular players, never another admin.
  if (!isOwnerLevel && admins.includes(targetUid)) {
    throw new Error("Only the owner can remove another admin.");
  }

  // Verify the target is actually a member before decrementing memberCount,
  // otherwise a stale/duplicate kick drives the count below the real total.
  const memberRef = doc(leagueMembersCollection(leagueId), targetUid);
  const memberSnap = await getDoc(memberRef);
  if (!memberSnap.exists()) throw new Error("That player is not a member of this league.");

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.delete(memberRef);
  const leagueUpdate: Record<string, unknown> = { memberCount: increment(-1), updatedAt: now };
  // Removing an admin (owner-only path above) also drops them from adminUids so
  // they don't linger as a non-member manager.
  if (admins.includes(targetUid)) leagueUpdate.adminUids = arrayRemove(targetUid);
  batch.update(doc(db, "leagues", leagueId), leagueUpdate);
  await batch.commit();
}

/** Promote a league member to co-admin. Owner-only, unless the caller is a site
 *  admin (super-admin over any league). The owner stays the owner; a co-admin can
 *  manage the league but not disband, transfer, or manage admins. */
export async function addLeagueAdmin(leagueId: string, actorUid: string, targetUid: string, isSiteAdmin = false): Promise<void> {
  const league = await getLeague(leagueId);
  if (!league) throw new Error("League not found.");
  if (league.organizerUid !== actorUid && !isSiteAdmin) throw new Error("Only the league owner can add admins.");
  if (targetUid === league.organizerUid) throw new Error("The owner already has full control.");
  const memberSnap = await getDoc(doc(leagueMembersCollection(leagueId), targetUid));
  if (!memberSnap.exists()) throw new Error("That player must join the league before becoming an admin.");
  await updateDoc(doc(db, "leagues", leagueId), {
    adminUids: arrayUnion(targetUid),
    updatedAt: new Date().toISOString(),
  });
}

/** Demote a co-admin back to a regular player. Owner-only, unless a site admin. */
export async function removeLeagueAdmin(leagueId: string, actorUid: string, targetUid: string, isSiteAdmin = false): Promise<void> {
  const league = await getLeague(leagueId);
  if (!league) throw new Error("League not found.");
  if (league.organizerUid !== actorUid && !isSiteAdmin) throw new Error("Only the league owner can remove admins.");
  await updateDoc(doc(db, "leagues", leagueId), {
    adminUids: arrayRemove(targetUid),
    updatedAt: new Date().toISOString(),
  });
}

// ── Queries ──

export async function getAllLeagues(): Promise<League[]> {
  const snap = await getDocs(query(leaguesCollection(), orderBy("createdAt", "desc"), limit(100)));
  return snap.docs.map((d) => d.data() as League);
}

export async function getLeague(leagueId: string): Promise<League | null> {
  const snap = await getDoc(doc(db, "leagues", leagueId));
  return snap.exists() ? (snap.data() as League) : null;
}

export async function getLeagueBySlug(slug: string): Promise<League | null> {
  // Shared links arrive mangled (capitalized by chat apps, trailing slashes or
  // punctuation) — slugs are always lowercase, so normalize before the lookup.
  const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!clean) return null;
  const nameSnap = await getDoc(doc(db, "leaguenames", clean));
  if (!nameSnap.exists()) return null;
  const { leagueId } = nameSnap.data() as { leagueId: string };
  return getLeague(leagueId);
}

export async function getLeagueMembers(leagueId: string): Promise<LeagueMember[]> {
  const snap = await getDocs(leagueMembersCollection(leagueId));
  return snap.docs.map((d) => d.data() as LeagueMember);
}

export async function getLeaguesForStore(storeSlug: string): Promise<League[]> {
  // Include leagues that reference any member of this store's admin-merge group
  // (a league may store the canonical slug or any member slug), deduped by id.
  const index = buildAliasIndex(await getStoreAliases());
  const group = groupForSlug(storeSlug, index);
  const slugs = group ? group.memberSlugs : [storeSlug];
  const snaps = await Promise.all(
    slugs.map((s) =>
      getDocs(query(leaguesCollection(), where("storeSlugs", "array-contains", s), limit(50))),
    ),
  );
  const byId = new Map<string, League>();
  for (const snap of snaps) {
    for (const d of snap.docs) {
      const l = d.data() as League;
      byId.set(l.id, l);
    }
  }
  return [...byId.values()];
}

// ── Subscriptions ──

export function subscribeToLeague(leagueId: string, cb: (league: League | null) => void): Unsubscribe {
  return onSnapshot(doc(db, "leagues", leagueId), (snap) => {
    cb(snap.exists() ? (snap.data() as League) : null);
  });
}

export function subscribeToLeagueMembers(
  leagueId: string,
  cb: (members: LeagueMember[]) => void,
): Unsubscribe {
  return onSnapshot(leagueMembersCollection(leagueId), (snap) => {
    cb(snap.docs.map((d) => d.data() as LeagueMember));
  });
}
