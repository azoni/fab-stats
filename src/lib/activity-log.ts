import { doc, setDoc, addDoc, collection, getDocs, query, orderBy, limit, where, startAfter, getDoc, increment } from "firebase/firestore";
import { db, auth } from "@/lib/firebase";
import { logToEcosystem } from "./mcp-webhook";

export type ActivityAction =
  | "showcase_edit"
  | "profile_update"
  | "profile_share"
  | "placement_share"
  | "bestfinish_share"
  | "event_share"
  | "rivalry_share"
  | "compare_share"
  | "meta_share"
  | "kudos_given"
  | "fabdoku_share"
  | "crossword_share"
  | "heroguesser_share"
  | "matchupmania_share"
  | "trivia_share"
  | "timeline_share"
  | "connections_share"
  | "fabdoku_card_share"
  | "brutebrawl_share"
  | "rhinarsrampage_share"
  | "kayosknockout_share"
  | "ninjacombo_share"
  | "shadowstrike_share"
  | "bladedash_share"
  | "trends_share"
  | "onthisday_share"
  | "team_share"
  | "wrapped_open"
  | "wrapped_share"
  | "background_change";

export interface ActivityEvent {
  id: string;
  action: ActivityAction;
  uid: string;
  username: string;
  ts: string;
  meta?: string;
}

// 60-second throttle per (uid, action) to prevent spam
const _lastLogged = new Map<string, number>();
const THROTTLE_MS = 60_000;

// Cached profile username — set by AuthContext when profile loads
let _cachedUsername: string | null = null;

/** Called from AuthContext to cache the profile username for activity logging. */
export function setActivityUsername(username: string | null) {
  _cachedUsername = username;
}

/** Fire-and-forget: log a user activity event. */
export function logActivity(action: ActivityAction, meta?: string) {
  const user = auth.currentUser;
  if (!user) return;

  const key = `${user.uid}:${action}`;
  const now = Date.now();
  if ((_lastLogged.get(key) ?? 0) + THROTTLE_MS > now) return;
  _lastLogged.set(key, now);

  const username = _cachedUsername || user.displayName || user.email?.split("@")[0] || "unknown";

  try {
    // Aggregate counter
    setDoc(doc(db, "analytics", "featureUsage"), { [action]: increment(1) }, { merge: true }).catch(() => {});

    // Detail doc
    const data: Record<string, unknown> = {
      action,
      uid: user.uid,
      username,
      ts: new Date().toISOString(),
    };
    if (meta) data.meta = meta;
    addDoc(collection(db, "adminActivity"), data).catch(() => {});

    logToEcosystem("fabstats_activity");
  } catch {
    // Fire and forget
  }
}

export const ACTIVITY_LABELS: Record<ActivityAction, string> = {
  showcase_edit: "edited their showcase",
  profile_update: "updated their profile",
  profile_share: "shared their profile card",
  placement_share: "shared a placement card",
  bestfinish_share: "shared a best finish card",
  event_share: "shared an event result",
  rivalry_share: "shared a rivalry card",
  compare_share: "shared a comparison card",
  meta_share: "shared a meta breakdown",
  kudos_given: "gave kudos",
  fabdoku_share: "shared a fabdoku result",
  crossword_share: "shared a crossword result",
  heroguesser_share: "shared a hero guesser result",
  matchupmania_share: "shared a matchup mania result",
  trivia_share: "shared a trivia result",
  timeline_share: "shared a timeline result",
  connections_share: "shared a connections result",
  fabdoku_card_share: "shared a fabdoku cards result",
  brutebrawl_share: "shared a brute brawl result",
  rhinarsrampage_share: "shared a rhinars rampage result",
  kayosknockout_share: "shared a kayos knockout result",
  ninjacombo_share: "shared a Katsu's Combo result",
  shadowstrike_share: "shared a shadow strike result",
  bladedash_share: "shared a blade dash result",
  trends_share: "shared their stats summary",
  onthisday_share: "shared an on this day card",
  team_share: "shared a team card",
  wrapped_open: "opened their Wrapped pack",
  wrapped_share: "shared their Wrapped",
  background_change: "changed their background",
};

/** Admin: read feature usage counters (single doc read). */
export async function getFeatureUsageCounts(): Promise<Record<string, number>> {
  const snap = await getDoc(doc(db, "analytics", "featureUsage"));
  return (snap.data() as Record<string, number>) || {};
}

/** Admin: paginated activity feed. */
export async function getActivityFeed(
  pageSize: number = 50,
  actionFilter?: ActivityAction,
  cursor?: string,
): Promise<{ events: ActivityEvent[]; hasMore: boolean }> {
  const col = collection(db, "adminActivity");
  const constraints: Parameters<typeof query>[1][] = [];

  if (actionFilter) constraints.push(where("action", "==", actionFilter));
  constraints.push(orderBy("ts", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(col, ...constraints));
  const events: ActivityEvent[] = [];
  snap.docs.slice(0, pageSize).forEach((d) => {
    const data = d.data();
    events.push({
      id: d.id,
      action: data.action,
      uid: data.uid,
      username: data.username,
      ts: data.ts,
      meta: data.meta,
    });
  });

  return { events, hasMore: snap.docs.length > pageSize };
}
