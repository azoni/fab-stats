/**
 * The updates from GEM as the pages see them: whether the player has them on, how the last look
 * went, and what it brought. The work itself is in gem-update.ts, which loads only when there is
 * something to look up.
 *
 * All of it is kept in this browser, one entry per account: the extension and the sign-in at
 * GEM belong to the browser, too.
 */
import type { Trouble } from "@/lib/gem-extension";
import type { Seen, Waiting } from "@/lib/gem-news";

export interface GemMemory {
  /** What the player chose. Not there before they were asked. */
  on?: boolean;
  /** When they started over, having no matches here: what they deleted before comes in, too.
   *  Until a look has worked. */
  anew?: string;
  /** The last time GEM answered */
  checkedAt?: number;
  /** The last time we asked */
  triedAt?: number;
  /** How that went, if it didn't work */
  trouble?: Trouble;
  /** The player's GEM number, as GEM said it the first time */
  gemId?: string;
  /** The number of whoever is signed in there, if that's the trouble */
  otherGemId?: string;
  /** The player has put away the request to sign in at GEM: what `checkedAt` was then (0 without
   *  one). So it's back when a look has worked since and GEM has signed them out again. */
  signInLater?: number;
  seen?: Seen;
  /** From this day on, `seen` had everything on GEM at the last look. "" for the whole history.
   *  Not there before the first look. */
  knownSince?: string;
  /** GEM had no matches with results at the last look */
  empty?: boolean;
  /** Events that don't come in by themselves (gem-news.ts), until the player has decided about
   *  them. Never an empty list. */
  waiting?: Waiting;
  /** What came in by itself, until the player has put it away or it's old */
  news?: { ids: string[]; at: number; achievements: string[] };
}

export interface GemState {
  /** The version of the extension in this browser; null without one that answers */
  extension: string | null;
  /** Set while GEM is being read. Page 0: no answer yet */
  reading: { page: number; pages: number } | null;
  /** The player went over to GEM to sign in there: look as soon as they are back */
  signingIn: boolean;
  memory: GemMemory;
}

export const NOTHING: GemState = { extension: null, reading: null, signingIn: false, memory: {} };

const keyOf = (who: string) => `fab-gem-update:${who}`;
let who: string | null = null;
let state: GemState = NOTHING;
/** What the browser had no room for. It holds until the page is closed. */
const unsaved = new Map<string, GemMemory>();
const listeners = new Set<() => void>();

function show(next: Partial<GemState>): void {
  state = { ...state, ...next };
  for (const tell of [...listeners]) tell();
}

const MINUTE = 60_000;
/** News that nobody puts away is no news any more after two days. */
const NEWS_STAYS = 2 * 24 * 60 * MINUTE;

/** What is kept for this player right now. Another tab may have changed it. */
export function memoryOf(player: string): GemMemory {
  try {
    const kept = unsaved.get(player) ?? (JSON.parse(localStorage.getItem(keyOf(player)) ?? "{}") as GemMemory);
    const { news, ...memory } = kept;
    return news && Date.now() - news.at < NEWS_STAYS ? { ...memory, news } : memory;
  } catch {
    return {};
  }
}

export const getGemState = () => state;

export function subscribeToGem(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Whose updates the pages show: an account's id, "guest", or null for nobody. */
export function showGemFor(player: string | null): void {
  who = player;
  show({ reading: null, signingIn: false, memory: player ? memoryOf(player) : {} });
}

export const showExtension = (extension: string | null) => show({ extension });
export const showReading = (reading: GemState["reading"]) => show({ reading });
export const showSigningIn = (signingIn: boolean) => show({ signingIn });

export function keepForGem(player: string, change: (memory: GemMemory) => GemMemory): void {
  const memory = change(memoryOf(player));
  try {
    localStorage.setItem(keyOf(player), JSON.stringify(memory));
    unsaved.delete(player);
  } catch {
    unsaved.set(player, memory);
  }
  if (player === who) show({ memory });
}

/** A guest's matches have moved to their account. With them goes whether the updates are on, and
 *  what the guest has decided about other events. */
export function passToAccount(uid: string): void {
  const { on, seen, waiting } = memoryOf("guest");
  if (!seen) return;
  keepForGem(uid, (memory) => ({
    on,
    ...memory,
    seen: { ...seen, ...memory.seen },
    waiting: waiting || memory.waiting ? { ...waiting, ...memory.waiting } : undefined,
  }));
}

/** For a guest who has an account now. The next guest here can be somebody else. */
export function forgetForGem(player: string): void {
  unsaved.delete(player);
  try {
    localStorage.removeItem(keyOf(player));
  } catch {
    // Switched off: then there's nothing in it
  }
  if (player === who) show({ memory: {} });
}

/** Another tab has changed it. Returns whether that brought matches this tab doesn't know yet. */
export function hearFromOtherTab(event: StorageEvent): boolean {
  if (!who || event.key !== keyOf(who)) return false;
  const before = state.memory.news?.at;
  const memory = memoryOf(who);
  show({ memory });
  return !!memory.news && memory.news.at !== before;
}

/** Whether new matches come in by themselves in this browser, or would once the player has signed in
 *  at GEM, which the home page asks for. Three days of trouble, or without the extension, are no
 *  reason to doubt it. */
export function comeByThemselves({ extension, memory }: GemState, now: number): boolean {
  const { on, trouble, checkedAt = 0 } = memory;
  if (!on || now - checkedAt < 3 * 24 * 60 * MINUTE) return !!on;
  return !!extension && (!trouble || asksForSignIn(memory));
}

/** Whether everything from GEM is here, because we looked within the last day. */
export function isUpToDate({ memory: { on, trouble, waiting, checkedAt = 0 } }: GemState, now: number): boolean {
  return !!on && !trouble && !waiting && now - checkedAt < 24 * 60 * MINUTE;
}

/** Minutes until the next look by itself. Finding out whether the player is signed in at GEM by
 *  now takes only one page, and until then the pages say that they aren't. */
const PAUSE: Partial<Record<Trouble | "none", number>> = { "signed-out": 1, "no-answer": 10, failed: 10 };

/** Whether to look by itself again: every half hour, sooner after some troubles. */
export function isDue({ memory: { on, triedAt, trouble }, signingIn }: GemState, now: number): boolean {
  if (!on) return false;
  if (!triedAt || triedAt > now || (signingIn && trouble === "signed-out")) return true;
  return now - triedAt >= (PAUSE[trouble ?? "none"] ?? 30) * MINUTE;
}

/** Whether the home page asks the player to sign in at GEM. */
export const asksForSignIn = ({ on, trouble, signInLater, checkedAt = 0 }: GemMemory): boolean =>
  !!on && trouble === "signed-out" && signInLater !== checkedAt;

/** The look that the pages show. Not while we only find out whether a player who was signed out is
 *  signed in at GEM by now: until GEM says yes, what the pages say stays. */
export const lookOnShow = ({ reading, signingIn, memory }: GemState): GemState["reading"] =>
  reading && (memory.trouble !== "signed-out" || signingIn || reading.page > 0) ? reading : null;
