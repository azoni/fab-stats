import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  onSnapshot,
  query,
  where,
  increment,
  writeBatch,
  limit,
  deleteField,
  arrayRemove,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { containsProfanity } from "./profanity-filter";
import type { Team, TeamMember, TeamInvite, UserProfile } from "@/types";

// ── Helpers ──

function teamsCollection() {
  return collection(db, "teams");
}

function membersCollection(teamId: string) {
  return collection(db, "teams", teamId, "members");
}

function teamNamesCollection() {
  return collection(db, "teamnames");
}

function teamInvitesCollection() {
  return collection(db, "teamInvites");
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getInviteId(teamId: string, targetUid: string): string {
  return `${teamId}_${targetUid}`;
}

// ── Multi-team helpers ──

/** Read a profile's team list. Falls back to legacy single-team `teamId` for
 *  profiles that haven't been touched since multi-team migration. */
export function getProfileTeamIds(profile: Pick<UserProfile, "teamIds" | "teamId">): string[] {
  if (profile.teamIds && profile.teamIds.length > 0) return profile.teamIds;
  if (profile.teamId) return [profile.teamId];
  return [];
}

/** Resolve the primary (default) team for badges, /team navigation, etc. */
export function getProfilePrimaryTeamId(
  profile: Pick<UserProfile, "primaryTeamId" | "teamId" | "teamIds">,
): string | null {
  if (profile.primaryTeamId) return profile.primaryTeamId;
  if (profile.teamId) return profile.teamId;
  if (profile.teamIds && profile.teamIds.length > 0) return profile.teamIds[0];
  return null;
}

/** Field updates for a user profile when joining a team. Adds the team to
 *  the membership array; if the user has no primary team, this team becomes
 *  the primary (and the legacy `teamId` mirror is set so older code keeps
 *  working until it's all migrated). */
function joinTeamProfileUpdates(
  profile: Pick<UserProfile, "primaryTeamId" | "teamId" | "teamIds">,
  teamId: string,
): Record<string, unknown> {
  const currentTeams = getProfileTeamIds(profile);
  const nextTeams = currentTeams.includes(teamId) ? currentTeams : [...currentTeams, teamId];
  const updates: Record<string, unknown> = { teamIds: nextTeams };
  const primary = getProfilePrimaryTeamId(profile);
  if (!primary) {
    updates.primaryTeamId = teamId;
    updates.teamId = teamId; // legacy mirror
  }
  return updates;
}

/** Field updates when leaving a team. Removes from the membership array;
 *  if the leaving team was the primary, promotes the next remaining team
 *  (or clears the primary entirely if none are left). The legacy `teamId`
 *  mirror tracks the primary so older code keeps working. */
function leaveTeamProfileUpdates(
  profile: Pick<UserProfile, "primaryTeamId" | "teamId" | "teamIds">,
  teamId: string,
): Record<string, unknown> {
  const currentTeams = getProfileTeamIds(profile);
  const remaining = currentTeams.filter((t) => t !== teamId);
  const updates: Record<string, unknown> = { teamIds: remaining };
  const wasPrimary = getProfilePrimaryTeamId(profile) === teamId;
  if (wasPrimary) {
    const nextPrimary = remaining[0] || "";
    updates.primaryTeamId = nextPrimary;
    updates.teamId = nextPrimary; // legacy mirror
  }
  return updates;
}

/** A profile as it is stored. The one a page holds may be from before a change elsewhere,
 *  and writing a list of teams made from that would drop the newer ones. */
async function readProfile(uid: string): Promise<UserProfile> {
  const snap = await getDoc(doc(db, "users", uid, "profile", "main"));
  return (snap.data() as UserProfile) ?? ({} as UserProfile);
}

/** What changes in a player's profile when others take them off a team, or null if it
 *  doesn't name the team. A private profile can't be read by others: without a primary
 *  team, the next one counts. */
async function takeOffTeamUpdates(uid: string, teamId: string): Promise<Record<string, unknown> | null> {
  try {
    const profile = await readProfile(uid);
    return getProfileTeamIds(profile).includes(teamId) ? leaveTeamProfileUpdates(profile, teamId) : null;
  } catch {
    return { teamIds: arrayRemove(teamId), primaryTeamId: "", teamId: "" };
  }
}

/** Commits a change to a member and their profile. The rules refuse the part about the
 *  profile when it is private and doesn't name the team, or is gone: then without it. */
async function commitWithProfile(build: (batch: WriteBatch, withProfile: boolean) => void): Promise<void> {
  const commit = (withProfile: boolean) => {
    const batch = writeBatch(db);
    build(batch, withProfile);
    return batch.commit();
  };
  await commit(true).catch((e: { code?: string }) => {
    if (e.code !== "permission-denied") throw e;
    return commit(false);
  });
}

// ── CRUD ──

export async function createTeam(
  profile: UserProfile,
  matchCount: number,
  opts: {
    name: string;
    slug?: string;
    description?: string;
    joinMode: "open" | "invite";
    visibility?: "public" | "private";
  },
): Promise<string> {
  if (matchCount < 15) {
    throw new Error("You need at least 15 logged matches to create a team.");
  }
  const trimmedName = opts.name.trim();
  if (!trimmedName || trimmedName.length > 50) {
    throw new Error("Team name must be 1-50 characters.");
  }
  if (containsProfanity(trimmedName)) {
    throw new Error("Team name contains inappropriate language.");
  }
  if (opts.description && opts.description.length > 500) {
    throw new Error("Description must be 500 characters or less.");
  }
  if (opts.description && containsProfanity(opts.description)) {
    throw new Error("Description contains inappropriate language.");
  }

  const nameLower = opts.slug ? opts.slug.toLowerCase().replace(/[^a-z0-9]/g, "") : slugify(trimmedName);
  if (!nameLower || nameLower.length < 2) {
    throw new Error("URL slug must be at least 2 characters.");
  }
  if (nameLower.length > 30) {
    throw new Error("URL slug must be 30 characters or less.");
  }

  // Check name uniqueness
  const nameDoc = await getDoc(doc(db, "teamnames", nameLower));
  if (nameDoc.exists()) {
    throw new Error("This URL slug is already taken.");
  }

  const now = new Date().toISOString();
  const teamRef = doc(teamsCollection());
  const teamId = teamRef.id;

  const teamData: Record<string, unknown> = {
    id: teamId,
    name: trimmedName,
    nameLower,
    ownerUid: profile.uid,
    joinMode: opts.joinMode,
    visibility: opts.visibility || "public",
    memberCount: 1,
    createdAt: now,
    updatedAt: now,
  };
  if (opts.description) teamData.description = opts.description;

  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "owner",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  // Create team doc first — member rules use get() on the team doc,
  // and Firestore get() in rules sees pre-batch state, so the team
  // must exist before the member doc can be created.
  await setDoc(teamRef, teamData);

  const batch = writeBatch(db);
  batch.set(doc(membersCollection(teamId), profile.uid), memberData);
  batch.set(doc(db, "teamnames", nameLower), { teamId, name: trimmedName });
  batch.update(
    doc(db, "users", profile.uid, "profile", "main"),
    joinTeamProfileUpdates(await readProfile(profile.uid), teamId),
  );
  await batch.commit();

  return teamId;
}

export async function updateTeam(
  teamId: string,
  updates: Partial<Pick<Team, "name" | "description" | "joinMode" | "visibility" | "accentColor">> & { slug?: string },
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  const teamSnap = await getDoc(doc(db, "teams", teamId));
  const currentTeam = teamSnap.data() as Team | undefined;

  // Resolve new slug: explicit slug param > derived from name > unchanged
  let newNameLower: string | null = null;
  if (updates.slug !== undefined) {
    newNameLower = updates.slug.toLowerCase().replace(/[^a-z0-9]/g, "");
  } else if (updates.name !== undefined) {
    newNameLower = slugify(updates.name.trim());
  }

  if (updates.name !== undefined) {
    const trimmedName = updates.name.trim();
    if (!trimmedName || trimmedName.length > 50) {
      throw new Error("Team name must be 1-50 characters.");
    }
    if (containsProfanity(trimmedName)) {
      throw new Error("Team name contains inappropriate language.");
    }
    updateData.name = trimmedName;
  }

  if (updates.description !== undefined) {
    if (updates.description.length > 500) {
      throw new Error("Description must be 500 characters or less.");
    }
    if (updates.description && containsProfanity(updates.description)) {
      throw new Error("Description contains inappropriate language.");
    }
    updateData.description = updates.description;
  }

  if (updates.joinMode !== undefined) {
    updateData.joinMode = updates.joinMode;
  }

  if (updates.visibility !== undefined) {
    updateData.visibility = updates.visibility;
  }

  if (updates.accentColor !== undefined) {
    updateData.accentColor = updates.accentColor;
  }

  if (newNameLower !== null) {
    if (!newNameLower || newNameLower.length < 2) {
      throw new Error("URL slug must be at least 2 characters.");
    }
    if (newNameLower.length > 30) {
      throw new Error("URL slug must be 30 characters or less.");
    }

    if (currentTeam && currentTeam.nameLower !== newNameLower) {
      const nameDoc = await getDoc(doc(db, "teamnames", newNameLower));
      if (nameDoc.exists()) {
        throw new Error("This URL slug is already taken.");
      }

      const batch = writeBatch(db);
      batch.delete(doc(db, "teamnames", currentTeam.nameLower));
      batch.set(doc(db, "teamnames", newNameLower), { teamId, name: (updateData.name as string) || currentTeam.name });
      updateData.nameLower = newNameLower;
      batch.update(doc(db, "teams", teamId), updateData);
      await batch.commit();
      return;
    }
  }

  await updateDoc(doc(db, "teams", teamId), updateData);
}

export async function disbandTeam(teamId: string, ownerUid: string): Promise<void> {
  const teamSnap = await getDoc(doc(db, "teams", teamId));
  if (!teamSnap.exists()) throw new Error("Team not found.");
  const team = teamSnap.data() as Team;
  if (team.ownerUid !== ownerUid) throw new Error("Only the team owner can disband.");

  // Everything that needs somebody who runs the team goes first, the owner and
  // the team itself last
  const [invites, members] = await Promise.all([
    getDocs(query(teamInvitesCollection(), where("teamId", "==", teamId), where("status", "==", "pending"))),
    getDocs(membersCollection(teamId)),
  ]);
  const others = members.docs.filter((m) => m.id !== ownerUid);
  const profiles = await Promise.all(others.map((m) => takeOffTeamUpdates(m.id, teamId)));
  const removals: ((batch: WriteBatch, withProfile: boolean) => void)[] = [
    ...invites.docs.map((d) => (batch: WriteBatch) => void batch.delete(d.ref)),
    ...others.map((m, i) => (batch: WriteBatch, withProfile: boolean) => {
      batch.delete(m.ref);
      if (withProfile && profiles[i]) batch.update(doc(db, "users", m.id, "profile", "main"), profiles[i]);
    }),
  ];
  for (let i = 0; i < removals.length; i += 200) {
    const group = removals.slice(i, i + 200);
    const batch = writeBatch(db);
    group.forEach((remove) => remove(batch, true));
    await batch.commit().catch(async (e: { code?: string }) => {
      if (e.code !== "permission-denied") throw e;
      // One of them stops the others: one at a time, then
      for (const remove of group) await commitWithProfile(remove);
    });
  }

  const batch = writeBatch(db);
  batch.delete(doc(membersCollection(teamId), ownerUid));
  const ownProfile = await takeOffTeamUpdates(ownerUid, teamId);
  if (ownProfile) batch.update(doc(db, "users", ownerUid, "profile", "main"), ownProfile);
  batch.delete(doc(db, "teamnames", team.nameLower));
  batch.delete(doc(db, "teams", teamId));
  await batch.commit();
}

// ── Members ──

export async function joinTeam(teamId: string, profile: UserProfile): Promise<void> {
  const stored = await readProfile(profile.uid);
  if (getProfileTeamIds(stored).includes(teamId)) {
    throw new Error("You are already on this team.");
  }
  const teamSnap = await getDoc(doc(db, "teams", teamId));
  if (!teamSnap.exists()) throw new Error("Team not found.");
  const team = teamSnap.data() as Team;
  if (team.joinMode !== "open") throw new Error("This team is invite-only.");

  const now = new Date().toISOString();
  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "member",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  const batch = writeBatch(db);
  batch.set(doc(membersCollection(teamId), profile.uid), memberData);
  batch.update(doc(db, "teams", teamId), { memberCount: increment(1), updatedAt: now });
  batch.update(
    doc(db, "users", profile.uid, "profile", "main"),
    joinTeamProfileUpdates(stored, teamId),
  );
  await batch.commit();
}

export async function leaveTeam(teamId: string, uid: string): Promise<void> {
  const memberSnap = await getDoc(doc(membersCollection(teamId), uid));
  if (!memberSnap.exists()) throw new Error("You are not a member of this team.");
  const member = memberSnap.data() as TeamMember;
  if (member.role === "owner") {
    throw new Error("The team owner cannot leave. Transfer ownership or disband the team.");
  }

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.delete(doc(membersCollection(teamId), uid));
  batch.update(doc(db, "teams", teamId), { memberCount: increment(-1), updatedAt: now });
  batch.update(doc(db, "users", uid, "profile", "main"), leaveTeamProfileUpdates(await readProfile(uid), teamId));
  await batch.commit();
}

export async function kickMember(teamId: string, kickerUid: string, targetUid: string): Promise<void> {
  // Verify kicker is owner or admin
  const kickerSnap = await getDoc(doc(membersCollection(teamId), kickerUid));
  if (!kickerSnap.exists()) throw new Error("You are not a member of this team.");
  const kicker = kickerSnap.data() as TeamMember;
  if (kicker.role !== "owner" && kicker.role !== "admin") {
    throw new Error("Only owners and admins can kick members.");
  }

  // Can't kick the owner
  const targetSnap = await getDoc(doc(membersCollection(teamId), targetUid));
  if (!targetSnap.exists()) throw new Error("Member not found.");
  const target = targetSnap.data() as TeamMember;
  if (target.role === "owner") throw new Error("Cannot kick the team owner.");

  const profileUpdates = await takeOffTeamUpdates(targetUid, teamId);

  const now = new Date().toISOString();
  await commitWithProfile((batch, withProfile) => {
    batch.delete(doc(membersCollection(teamId), targetUid));
    batch.update(doc(db, "teams", teamId), { memberCount: increment(-1), updatedAt: now });
    if (withProfile && profileUpdates) batch.update(doc(db, "users", targetUid, "profile", "main"), profileUpdates);
  });
}

export async function updateMemberRole(
  teamId: string,
  updaterUid: string,
  targetUid: string,
  newRole: "admin" | "member",
): Promise<void> {
  const updaterSnap = await getDoc(doc(membersCollection(teamId), updaterUid));
  if (!updaterSnap.exists()) throw new Error("You are not a member of this team.");
  const updater = updaterSnap.data() as TeamMember;
  if (updater.role !== "owner" && updater.role !== "admin") {
    throw new Error("Only owners and admins can change roles.");
  }

  const targetSnap = await getDoc(doc(membersCollection(teamId), targetUid));
  if (!targetSnap.exists()) throw new Error("Member not found.");
  const target = targetSnap.data() as TeamMember;
  if (target.role === "owner") throw new Error("Cannot change the owner's role.");

  await updateDoc(doc(membersCollection(teamId), targetUid), { role: newRole });
}

export async function transferOwnership(teamId: string, ownerUid: string, newOwnerUid: string): Promise<void> {
  // Verify current owner
  const ownerSnap = await getDoc(doc(membersCollection(teamId), ownerUid));
  if (!ownerSnap.exists()) throw new Error("You are not a member of this team.");
  const owner = ownerSnap.data() as TeamMember;
  if (owner.role !== "owner") throw new Error("Only the owner can transfer ownership.");

  // Verify target is a member
  const targetSnap = await getDoc(doc(membersCollection(teamId), newOwnerUid));
  if (!targetSnap.exists()) throw new Error("Target is not a member of this team.");

  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(doc(membersCollection(teamId), ownerUid), { role: "admin" });
  batch.update(doc(membersCollection(teamId), newOwnerUid), { role: "owner" });
  batch.update(doc(db, "teams", teamId), { ownerUid: newOwnerUid, updatedAt: now });
  await batch.commit();
}

export async function updateMemberTitle(
  teamId: string,
  updaterUid: string,
  targetUid: string,
  title: string,
): Promise<void> {
  const updaterSnap = await getDoc(doc(membersCollection(teamId), updaterUid));
  if (!updaterSnap.exists()) throw new Error("You are not a member of this team.");
  const updater = updaterSnap.data() as TeamMember;
  if (updater.role !== "owner" && updater.role !== "admin") {
    throw new Error("Only owners and admins can set titles.");
  }

  const targetSnap = await getDoc(doc(membersCollection(teamId), targetUid));
  if (!targetSnap.exists()) throw new Error("Member not found.");

  const trimmed = title.trim().slice(0, 40);
  await updateDoc(doc(membersCollection(teamId), targetUid), { title: trimmed || deleteField() });
}

// ── Admin Force-Add ──

/**
 * Website admin force-adds a user to a team.
 * If the user is already on another team, removes them from it first.
 * Sets teamId on their profile so they get the full team experience
 * (badge, profile display, leaderboard sync).
 */
export async function forceAddMember(teamId: string, targetUid: string): Promise<void> {
  const teamSnap = await getDoc(doc(db, "teams", teamId));
  if (!teamSnap.exists()) throw new Error("Team not found.");

  const targetProfileSnap = await getDoc(doc(db, "users", targetUid, "profile", "main"));
  if (!targetProfileSnap.exists()) throw new Error("User not found.");
  const targetProfile = targetProfileSnap.data() as UserProfile;

  // If user is already on this team, just ensure their teamIds list contains it.
  const existingMember = await getDoc(doc(membersCollection(teamId), targetUid));
  if (existingMember.exists()) {
    if (!getProfileTeamIds(targetProfile).includes(teamId)) {
      await updateDoc(
        doc(db, "users", targetUid, "profile", "main"),
        joinTeamProfileUpdates(targetProfile, teamId),
      );
    }
    return;
  }

  // Multi-team: no need to remove from prior teams. Just add them to this one.
  const now = new Date().toISOString();
  const memberData: Record<string, unknown> = {
    uid: targetUid,
    username: targetProfile.username,
    displayName: targetProfile.displayName,
    role: "member",
    joinedAt: now,
  };
  if (targetProfile.photoUrl) memberData.photoUrl = targetProfile.photoUrl;

  const batch = writeBatch(db);
  batch.set(doc(membersCollection(teamId), targetUid), memberData);
  batch.update(doc(db, "teams", teamId), { memberCount: increment(1), updatedAt: now });
  batch.update(
    doc(db, "users", targetUid, "profile", "main"),
    joinTeamProfileUpdates(targetProfile, teamId),
  );
  await batch.commit();
}

/** Switch the user's primary team to one they're already a member of.
 *  Updates `primaryTeamId` and the legacy `teamId` mirror. Throws if the
 *  target team isn't in the user's `teamIds`. */
export async function setPrimaryTeam(uid: string, teamId: string): Promise<void> {
  if (!getProfileTeamIds(await readProfile(uid)).includes(teamId)) {
    throw new Error("You are not a member of that team.");
  }
  await updateDoc(doc(db, "users", uid, "profile", "main"), {
    primaryTeamId: teamId,
    teamId,
  });
}

// ── Invites ──

export async function sendTeamInvite(
  teamId: string,
  teamName: string,
  teamIconUrl: string | undefined,
  inviter: { uid: string; displayName: string },
  targetUid: string,
  targetUsername?: string,
): Promise<void> {
  const inviteId = getInviteId(teamId, targetUid);

  // Check target isn't already a member
  const existingMember = await getDoc(doc(membersCollection(teamId), targetUid));
  if (existingMember.exists()) {
    throw new Error("This user is already on your team.");
  }

  // Check for existing pending invite
  const existingSnap = await getDoc(doc(db, "teamInvites", inviteId));
  if (existingSnap.exists() && existingSnap.data().status === "pending") {
    throw new Error("An invite has already been sent to this user.");
  }

  const now = new Date().toISOString();

  const inviteData: Record<string, unknown> = {
    id: inviteId,
    teamId,
    teamName,
    inviterUid: inviter.uid,
    inviterName: inviter.displayName,
    targetUid,
    status: "pending",
    createdAt: now,
  };
  if (teamIconUrl) inviteData.teamIconUrl = teamIconUrl;
  if (targetUsername) inviteData.targetUsername = targetUsername;

  // Create invite + notification
  const batch = writeBatch(db);
  batch.set(doc(db, "teamInvites", inviteId), inviteData);

  const notifData: Record<string, unknown> = {
    type: "teamInvite",
    teamInviteId: inviteId,
    teamId,
    teamName,
    teamInviteFromUid: inviter.uid,
    teamInviteFromName: inviter.displayName,
    createdAt: now,
    read: false,
  };
  if (teamIconUrl) notifData.teamIconUrl = teamIconUrl;

  batch.set(doc(collection(db, "users", targetUid, "notifications")), notifData);
  await batch.commit();
}

export async function acceptTeamInvite(inviteId: string, profile: UserProfile): Promise<void> {
  const inviteSnap = await getDoc(doc(db, "teamInvites", inviteId));
  if (!inviteSnap.exists()) throw new Error("Invite not found.");
  const invite = inviteSnap.data() as TeamInvite;
  if (invite.status !== "pending") throw new Error("This invite is no longer pending.");
  if (invite.targetUid !== profile.uid) throw new Error("This invite is not for you.");

  const stored = await readProfile(profile.uid);
  if (getProfileTeamIds(stored).includes(invite.teamId)) {
    throw new Error("You are already on this team.");
  }

  const teamSnap = await getDoc(doc(db, "teams", invite.teamId));
  if (!teamSnap.exists()) throw new Error("Team no longer exists.");

  const now = new Date().toISOString();
  const memberData: Record<string, unknown> = {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    role: "member",
    joinedAt: now,
  };
  if (profile.photoUrl) memberData.photoUrl = profile.photoUrl;

  const batch = writeBatch(db);
  batch.update(doc(db, "teamInvites", inviteId), { status: "accepted" });
  batch.set(doc(membersCollection(invite.teamId), profile.uid), memberData);
  batch.update(doc(db, "teams", invite.teamId), { memberCount: increment(1), updatedAt: now });
  batch.update(
    doc(db, "users", profile.uid, "profile", "main"),
    joinTeamProfileUpdates(stored, invite.teamId),
  );
  await batch.commit();
}

export async function declineTeamInvite(inviteId: string): Promise<void> {
  await updateDoc(doc(db, "teamInvites", inviteId), { status: "declined" });
}

export async function cancelTeamInvite(inviteId: string): Promise<void> {
  await deleteDoc(doc(db, "teamInvites", inviteId));
}

// ── Queries ──

export async function getAllTeams(): Promise<Team[]> {
  const snap = await getDocs(query(teamsCollection(), where("memberCount", ">", 0), limit(50)));
  return snap.docs.map((d) => d.data() as Team);
}

export async function getTeam(teamId: string): Promise<Team | null> {
  const snap = await getDoc(doc(db, "teams", teamId));
  return snap.exists() ? (snap.data() as Team) : null;
}

export async function getTeamByName(nameLower: string): Promise<Team | null> {
  const nameSnap = await getDoc(doc(db, "teamnames", nameLower));
  if (!nameSnap.exists()) return null;
  const { teamId } = nameSnap.data() as { teamId: string };
  return getTeam(teamId);
}

export async function getTeamMembers(teamId: string): Promise<TeamMember[]> {
  const snap = await getDocs(membersCollection(teamId));
  return snap.docs.map((d) => d.data() as TeamMember);
}

export async function getPendingInvites(teamId: string): Promise<TeamInvite[]> {
  const snap = await getDocs(
    query(teamInvitesCollection(), where("teamId", "==", teamId), where("status", "==", "pending")),
  );
  return snap.docs.map((d) => d.data() as TeamInvite);
}

export async function getMyPendingInvites(uid: string): Promise<TeamInvite[]> {
  const snap = await getDocs(
    query(teamInvitesCollection(), where("targetUid", "==", uid), where("status", "==", "pending")),
  );
  return snap.docs.map((d) => d.data() as TeamInvite);
}

export async function searchTeams(
  prefix: string,
  maxResults = 10,
): Promise<{ teamId: string; name: string; nameLower: string }[]> {
  if (!prefix.trim()) return [];
  const lower = prefix.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!lower) return [];
  const end = lower.slice(0, -1) + String.fromCharCode(lower.charCodeAt(lower.length - 1) + 1);

  const snap = await getDocs(
    query(teamNamesCollection(), where("__name__", ">=", lower), where("__name__", "<", end), limit(maxResults)),
  );

  return snap.docs.map((d) => ({
    teamId: (d.data() as { teamId: string }).teamId,
    name: (d.data() as { name: string }).name,
    nameLower: d.id,
  }));
}

// ── Subscriptions ──

export function subscribeToTeam(teamId: string, cb: (team: Team | null) => void): Unsubscribe {
  return onSnapshot(doc(db, "teams", teamId), (snap) => {
    cb(snap.exists() ? (snap.data() as Team) : null);
  });
}

export function subscribeToTeamMembers(teamId: string, cb: (members: TeamMember[]) => void): Unsubscribe {
  return onSnapshot(membersCollection(teamId), (snap) => {
    cb(snap.docs.map((d) => d.data() as TeamMember));
  });
}

export function subscribeToMyInvites(uid: string, cb: (invites: TeamInvite[]) => void): Unsubscribe {
  return onSnapshot(
    query(teamInvitesCollection(), where("targetUid", "==", uid), where("status", "==", "pending")),
    (snap) => {
      cb(snap.docs.map((d) => d.data() as TeamInvite));
    },
  );
}
