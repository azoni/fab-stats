/**
 * Who may see which player, and under which name. The site's own rules
 * (firestore.rules) decide this for reads in the browser; functions use the
 * admin SDK, which skips those rules, so they have to ask here first.
 */
import type { Firestore } from "firebase-admin/firestore";
import type { UserProfile } from "../../../src/types/index.ts";
import { NamedPlayers } from "../../../src/lib/public-matches.ts";
import { isAdminEmail } from "./admin-check.ts";

export type Visibility = "public" | "friends" | "private";

export interface Viewer {
  uid: string;
  email: string | null;
}

export function visibilityOf(profile: Pick<UserProfile, "isPublic" | "profileVisibility">): Visibility {
  return profile.profileVisibility ?? (profile.isPublic ? "public" : "private");
}

export async function areFriends(db: Firestore, a: string, b: string): Promise<boolean> {
  const snap = await db.collection("friendships").doc([a, b].sort().join("_")).get();
  const data = snap.data();
  // Both have to be in the document itself: its id is chosen by whoever sent the request
  return (
    data?.status === "accepted" &&
    Array.isArray(data.participants) &&
    data.participants.includes(a) &&
    data.participants.includes(b)
  );
}

/** Decides for one viewer; looks up friendships and admin rights only when they matter. */
export class PlayerAccess {
  private admin: Promise<boolean> | null = null;

  constructor(
    private db: Firestore,
    private viewer: Viewer | null
  ) {}

  async maySee(uid: string, profile: UserProfile | undefined): Promise<boolean> {
    if (!profile) return false;
    if (this.viewer?.uid === uid) return true;
    const visibility = visibilityOf(profile);
    if (visibility === "public" && (this.viewer || !profile.hideFromGuests)) return true;
    if (!this.viewer) return false;
    if (visibility === "friends" && (await areFriends(this.db, this.viewer.uid, uid))) return true;
    this.admin ??= isAdminEmail(this.viewer.email);
    return this.admin;
  }
}

// ── Players who show their name on other players' profiles ──

const NAMED_TTL = 10 * 60_000;
let namedCache: { players: NamedPlayers; ts: number } | null = null;
let namedInFlight: Promise<NamedPlayers> | null = null;

/**
 * Everyone who switched on "Show Name on Opponent Profiles". The leaderboard
 * finds them; the profile decides, because a switch in Settings reaches the
 * leaderboard entry later.
 */
export async function getNamedPlayers(db: Firestore): Promise<NamedPlayers> {
  if (namedCache && Date.now() - namedCache.ts < NAMED_TTL) return namedCache.players;
  namedInFlight ??= (async () => {
    try {
      const entries = await db.collection("leaderboard").where("showNameOnProfiles", "==", true).select().get();
      const refs = entries.docs.map((d) => db.doc(`users/${d.id}/profile/main`));
      const profiles = refs.length
        ? await db.getAll(...refs, { fieldMask: ["showNameOnProfiles", "displayName", "gemId"] })
        : [];
      const players = new NamedPlayers(
        profiles
          .filter((p) => p.get("showNameOnProfiles") === true)
          .map((p) => ({ name: String(p.get("displayName") || ""), gemId: p.get("gemId") || undefined }))
      );
      namedCache = { players, ts: Date.now() };
      return players;
    } finally {
      namedInFlight = null;
    }
  })();
  return namedInFlight;
}
