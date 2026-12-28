import type { MatchRecord } from "@/types";

/**
 * The signed-in player's matches: read once, then shared by every page and component
 * that shows them (useMatches).
 *
 * That hook keeps the list up to date for changes made through it. Everything else that
 * writes a player's matches (an import, a restored backup, heroes from an opponent) calls
 * forgetMatches(), or the pages go on showing the list from before.
 */
type Read = (uid: string) => Promise<MatchRecord[]>;

let stored: { uid: string; matches: MatchRecord[] } | null = null;
let loading: { uid: string; done: Promise<void> } | null = null;
/** Counts every change, so that a list read in the meantime is known to be outdated */
let changes = 0;
const listeners = new Set<() => void>();

function changeTo(next: typeof stored): void {
  stored = next;
  changes++;
  for (const tell of [...listeners]) tell();
}

/** Tells the listener whenever the list was replaced or forgotten. Returns the way out. */
export function subscribeToMatches(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function getStoredMatches(uid: string | undefined): MatchRecord[] | null {
  return stored && stored.uid === uid ? stored.matches : null;
}

export function storeMatches(uid: string, matches: MatchRecord[]): void {
  changeTo({ uid, matches });
}

/** The stored matches of this player changed somewhere else: read them again before showing them. */
export function forgetMatches(uid: string): void {
  changeTo(stored?.uid === uid ? null : stored);
}

async function readUntilSettled(uid: string, read: Read): Promise<MatchRecord[]> {
  for (;;) {
    const before = changes;
    const matches = await read(uid);
    if (before === changes) return matches;
  }
}

/** Read the list (again). Asking twice at the same time reads once. */
export function loadMatches(uid: string, read: Read): Promise<void> {
  if (loading?.uid !== uid) {
    const done = readUntilSettled(uid, read)
      .then((matches) => storeMatches(uid, matches))
      .finally(() => {
        if (loading?.done === done) loading = null;
      });
    loading = { uid, done };
  }
  return loading.done;
}
