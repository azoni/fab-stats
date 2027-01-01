/**
 * What the home page knows about events that are missing here: netlify/functions/missing-events.mts
 * answers, and the answer is kept in this browser. So it's there with the page the next time, and
 * the question goes out about once a day.
 */
import { authFetch } from "@/lib/auth-fetch";
import { comeByThemselves, getGemState, memoryOf } from "@/lib/gem-update-state";
import type { MissingEvents } from "@/lib/missing-events";

interface Kept {
  at: number;
  /** How many matches the player had here then. With another number the answer is out of date. */
  count: number;
  missing: MissingEvents | null;
  /** How many matches were missing when the player put it away. Until the next import it takes more. */
  away?: number;
}

const AGAIN = 20 * 60 * 60_000;
const keyOf = (uid: string) => `fab-missing-events:${uid}`;

function read(uid: string): Kept | null {
  try {
    return JSON.parse(localStorage.getItem(keyOf(uid)) ?? "null") as Kept | null;
  } catch {
    return null;
  }
}

function keep(uid: string, kept: Kept): void {
  try {
    localStorage.setItem(keyOf(uid), JSON.stringify(kept));
  } catch {
    // Then it's asked again on the next visit
  }
}

/** What of it the player hasn't put away */
const toShow = ({ missing, away = 0 }: Kept) => (missing && missing.matches > away ? missing : null);

const isNew = (kept: Kept | null): kept is Kept => !!kept && kept.at <= Date.now() && Date.now() - kept.at < AGAIN;

async function ask(): Promise<MissingEvents | null> {
  const res = await authFetch("/api/missing-events", { method: "POST" });
  if (!res.ok) throw new Error(`missing-events: ${res.status}`);
  return ((await res.json()) as { missing: MissingEvents | null }).missing;
}

/** The question that's on its way */
let asking: { uid: string; answer: Promise<MissingEvents | null> } | null = null;
const asked = (uid: string) => (asking = asking?.uid === uid ? asking : { uid, answer: ask() });

/**
 * While the matches are still loading: on a phone that takes longer than the answer. Call what it
 * returns when the home page closes. Whoever comes back may have imported, and then it's out of date.
 */
export function askEarly(uid: string): () => void {
  // The pages hear a moment too late what this browser remembers about the updates from GEM
  const gem = { ...getGemState(), memory: memoryOf(uid) };
  if (!isNew(read(uid)) && !comeByThemselves(gem, Date.now())) {
    asked(uid).answer.catch(() => {}); // whoever takes it hears about it
  }
  return () => {
    asking = null;
  };
}

/** The answer that is here already. Undefined if it has to be asked for. */
export function keptAnswer(uid: string, count: number): MissingEvents | null | undefined {
  const kept = read(uid);
  return isNew(kept) && kept.count === count ? toShow(kept) : undefined;
}

export async function askFor(uid: string, count: number): Promise<MissingEvents | null> {
  const mine = asked(uid);
  const missing = await mine.answer.finally(() => {
    if (asking === mine) asking = null;
  });
  const before = read(uid);
  const away = missing && missing.since === before?.missing?.since ? before.away : undefined;
  const kept = { at: Date.now(), count, missing, away };
  keep(uid, kept);
  return toShow(kept);
}

export function putAway(uid: string): void {
  const kept = read(uid);
  if (kept) keep(uid, { ...kept, away: kept.missing?.matches });
}
