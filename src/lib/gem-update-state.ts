/**
 * The updates from GEM as the pages see them: whether the player has them on, how the last look
 * went, and what it brought. The work itself is in gem-update.ts, which loads only when there is
 * something to look up.
 *
 * All of it is kept in this browser, one entry per account: the extension and the sign-in at
 * GEM belong to the browser, too.
 */
import type { Seen } from "@/lib/gem-news";
import type { GemTrouble } from "@/lib/gem-extension";

/** Why a look brought no answer. "other-player": somebody else is signed in at GEM here.
 *  "unreadable": GEM's pages aren't what we know. */
export type Trouble = GemTrouble | "other-player" | "unreadable";

export interface GemMemory {
  /** What the player chose. Not there before they were asked. */
  on?: boolean;
  /** The last time GEM answered */
  checkedAt?: number;
  /** The last time we asked */
  triedAt?: number;
  /** How that went, if it didn't work */
  trouble?: Trouble;
  /** The player's GEM number, as GEM said it the first time */
  gemId?: string;
  /** With "other-player": the number of whoever is signed in there */
  otherGemId?: string;
  seen?: Seen;
  /** The oldest day that the last look got to. Not there before the first look. */
  lastRead?: string;
  /** GEM has events that don't come in by themselves (gem-news.ts), and the player doesn't know yet */
  waiting?: boolean;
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
const listeners = new Set<() => void>();

function show(next: Partial<GemState>): void {
  state = { ...state, ...next };
  for (const tell of [...listeners]) tell();
}

const MINUTE = 60_000;
/** News that nobody puts away is no news any more after two days. */
const NEWS_STAYS = 2 * 24 * 60 * MINUTE;

function read(player: string): GemMemory {
  try {
    const { news, ...memory } = JSON.parse(localStorage.getItem(keyOf(player)) ?? "{}") as GemMemory;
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
  show({ reading: null, signingIn: false, memory: player ? read(player) : {} });
}

export const showExtension = (extension: string | null) => show({ extension });
export const showReading = (reading: GemState["reading"]) => show({ reading });
export const showSigningIn = (signingIn: boolean) => show({ signingIn });

/** Changes what is kept for this player, starting from what is there now: another tab may have changed it. */
export function keepForGem(player: string, change: (memory: GemMemory) => GemMemory): void {
  const memory = change(read(player));
  try {
    localStorage.setItem(keyOf(player), JSON.stringify(memory));
  } catch {
    // Storage is full or switched off: then it holds until the page is closed
  }
  if (player === who) show({ memory });
}

/** Another tab has changed it. Returns whether that brought matches this tab doesn't know yet. */
export function hearFromOtherTab(event: StorageEvent): boolean {
  if (!who || event.key !== keyOf(who)) return false;
  const before = state.memory.news?.at;
  const memory = read(who);
  show({ memory });
  return !!memory.news && memory.news.at !== before;
}

/** Whether everything from GEM is here, because we looked within the last day. */
export function isUpToDate({ memory: { on, trouble, checkedAt = 0 } }: GemState, now: number): boolean {
  return !!on && !trouble && now - checkedAt < 24 * 60 * MINUTE;
}

/** Whether to look by itself again: every half hour, a little sooner if GEM didn't answer. */
export function isDue({ memory: { on, triedAt, trouble }, signingIn }: GemState, now: number): boolean {
  if (!on) return false;
  if (!triedAt || triedAt > now || (signingIn && trouble === "signed-out")) return true;
  return now - triedAt >= (trouble === "no-answer" ? 10 : 30) * MINUTE;
}
