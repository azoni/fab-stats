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

/**
 * Opponents' heroes that were just saved, by match: into the list, unless the player has
 * entered another one. Returns those matches as the list has them. It can know more than
 * whoever looked the heroes up, as the player goes on using the page meanwhile. Without a
 * list there is nothing to return, and the next one is read from the database anyway.
 */
export function addOpponentHeroes(uid: string, heroes: ReadonlyMap<string, string>): MatchRecord[] | null {
  if (stored?.uid !== uid) {
    forgetMatches(uid);
    return null;
  }
  const changed: MatchRecord[] = [];
  const matches = stored.matches.map((m) => {
    const hero = heroes.get(m.id);
    if (!hero || ![undefined, "", "Unknown", hero].includes(m.opponentHero)) return m;
    changed.push({ ...m, opponentHero: hero });
    return changed[changed.length - 1];
  });
  storeMatches(uid, matches);
  return changed;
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
