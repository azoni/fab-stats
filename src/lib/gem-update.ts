/**
 * Brings new matches from GEM by itself. The browser extension fetches the player's pages with
 * their own sign-in (gem-extension.ts), gem-reader.ts reads them, and what is new gets saved
 * like any other import.
 *
 * It only adds matches, only to the account whose GEM number the pages show, and only what is
 * clearly new (gem-news.ts).
 */
import type { User } from "firebase/auth";
import type { MatchRecord, UserProfile } from "@/types";
import { bringAlong, newAchievementsIn, resultsAt } from "@/lib/after-import";
import { getMatchesByUserId, importMatchesFirestore } from "@/lib/firestore-storage";
import { findExtension, GemError, getGemPage } from "@/lib/gem-extension";
import { allStored, isFromGem, isSeen, matchesOf, newsSince, remember, whatToImport } from "@/lib/gem-news";
import { parseExtensionJson, type PasteImportResult } from "@/lib/gem-paste-import";
import { readHistory, toPayload, type GemEvent, type GemHistory } from "@/lib/gem-reader";
import { getGemState, keepForGem, showReading, showSigningIn, type Trouble } from "@/lib/gem-update-state";
import { getDeletedMatches } from "@/lib/match-recycle-bin";
import { forgetMatches, getStoredMatches, loadMatches } from "@/lib/match-store";
import { getAllMatches, importMatchesLocal } from "@/lib/storage";

type MatchDraft = Omit<MatchRecord, "id" | "createdAt">;

/** Without a user it's a guest, whose matches are in the browser. */
export interface Player {
  user: User | null;
  profile: UserProfile | null;
}

const GUEST = "guest";
/** Stands behind the extension's version on matches that came in by themselves. */
const AUTO = " auto";

class Refused extends Error {
  constructor(
    readonly trouble: Trouble,
    readonly otherGemId?: string,
  ) {
    super(`GEM: ${trouble}`);
  }
}

/** What the pages say about a look that failed */
export function troubleIn(e: unknown): { trouble: Trouble; otherGemId?: string } {
  if (e instanceof GemError) return { trouble: e.trouble, otherGemId: undefined };
  if (e instanceof Refused) return { trouble: e.trouble, otherGemId: e.otherGemId };
  console.error("Reading GEM failed:", e);
  return { trouble: "no-answer", otherGemId: undefined };
}

/** Whether this is the player's own history, all of what was asked for, and in a shape we know. */
function checkAnswer({ events, gemId, missedPages }: GemHistory, own?: string): void {
  // With a page missing, the next look would stop before the gap and never fill it
  if (missedPages > 0) throw new Refused("no-answer");
  if (!gemId) throw new Refused("unreadable");
  if (own && own !== gemId) throw new Refused("other-player", gemId);
  // If GEM wrote its dates in a new way, all of it would come in as played today
  const over = events.filter((e) => !e.running);
  if (over.length > 0 && over.every((e) => !e.date)) throw new Refused("unreadable");
}

async function matchesHere(user: User | null): Promise<MatchRecord[]> {
  if (!user) return getAllMatches();
  if (!getStoredMatches(user.uid)) await loadMatches(user.uid, getMatchesByUserId);
  return getStoredMatches(user.uid) ?? [];
}

/** Saves what is chosen from GEM's matches, once it's known what is stored. */
async function save({ user, profile }: Player, choose: (stored: MatchRecord[]) => MatchDraft[], gemId: string) {
  let before: MatchRecord[] = [];
  const chosen = (stored: MatchRecord[]) => choose((before = stored));
  if (!user) {
    importMatchesLocal(chosen(getAllMatches()));
    forgetMatches(GUEST);
    const known = new Set(before.map((m) => m.id));
    return { ids: getAllMatches().flatMap((m) => (known.has(m.id) ? [] : [m.id])), achievements: [] };
  }
  const saved = await importMatchesFirestore(user.uid, chosen);
  await loadMatches(user.uid, getMatchesByUserId);
  const after = getStoredMatches(user.uid) ?? [];

  // The feed hears about an event once it's over, not after every round
  const running = before.filter((m) => m.dateGuessed && m.extensionVersion?.endsWith(AUTO));
  const untold = new Set([...saved.added, ...running.map((m) => m.id)]);
  const over = after.filter((m) => untold.has(m.id) && !m.dateGuessed);
  if (!profile || saved.added.length + saved.completed + over.length === 0)
    return { ids: saved.added, achievements: [] };

  const achievements = await newAchievementsIn(user.uid, before, after).catch(() => []);
  bringAlong({
    user,
    profile,
    count: over.length,
    added: over,
    after,
    toCount: saved.toCount,
    results: resultsAt(over, after),
    method: "extension",
    gemId,
  });
  return { ids: saved.added, achievements: achievements.map((a) => a.name) };
}

async function look(player: Player, who: string, anew: boolean): Promise<number> {
  const { user, profile } = player;
  const { gemId: numberBefore, seen: seenBefore, lastRead } = getGemState().memory;
  const seen = (!anew && seenBefore) || {};
  const own = profile?.gemId || numberBefore;
  const extension = await findExtension();
  const drafts = (event: GemEvent, gemId = "") => matchesOf(toPayload([event], gemId, `${extension}${AUTO}`));
  let progress = 0;
  const history = await readHistory(getGemPage, {
    isPlayer: (number) => !!number && number === (own || number),
    isKnown: async (event) => {
      if (isSeen(event, seen)) return true;
      const here = await matchesHere(user);
      return (!!event.date && event.date < newsSince(here, lastRead)) || allStored(drafts(event), here);
    },
    onProgress: (page, pages) => {
      if (page > progress) showReading({ page: (progress = page), pages });
    },
  });
  checkAnswer(history, own);
  const { gemId } = history;
  // One that is over but has no day can't be placed
  const events = history.events.filter((e) => e.date || e.running);

  let news = { ids: [] as string[], achievements: [] as string[] };
  let waiting = false;
  if (events.length === 0 || !events.every((e) => isSeen(e, seen))) {
    const here = await matchesHere(user);
    // An old one that the last look didn't get to isn't news, unless it has changed since
    const isOut = (e: GemEvent) => !!lastRead && !!e.date && e.date < lastRead && !(e.gemEventId in seen);
    // The oldest first: if saving stops halfway, the rest is still newer than what is here then
    const inOrder = [...events].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    const offers = inOrder.map((e) => ({ matches: drafts(e, gemId), isUnseen: !isSeen(e, seen) && !isOut(e) }));
    const choose = (stored: MatchRecord[], deleted: MatchRecord[]) =>
      whatToImport(offers, stored, deleted, newsSince(stored, lastRead));

    const missing = choose(here, []);
    // Without a number to compare, it's the player's history only if some of it is here
    if (!own && here.length > 0 && missing.known === 0) throw new Refused("other-player", gemId);
    if (events.length === 0 && here.some(isFromGem)) throw new Refused("unreadable");
    if (missing.matches.length > 0 || missing.waiting) {
      const deleted = user && !anew ? await getDeletedMatches(user.uid) : [];
      const choice = choose(here, deleted);
      waiting = choice.waiting;
      if (choice.matches.length > 0) news = await save(player, (stored) => choose(stored, deleted).matches, gemId);
    }
  }

  const now = Date.now();
  const days = events.flatMap((e) => e.date || []).sort();
  showSigningIn(false);
  keepForGem(who, (memory) => ({
    ...memory,
    trouble: undefined,
    otherGemId: undefined,
    gemId,
    checkedAt: now,
    triedAt: now,
    seen: remember(events, memory.seen ?? {}),
    lastRead: days[0] ?? memory.lastRead,
    waiting: waiting || memory.waiting,
    ...(news.ids.length > 0 && {
      news: {
        at: now,
        ids: [...(memory.news?.ids ?? []), ...news.ids],
        achievements: [...(memory.news?.achievements ?? []), ...news.achievements],
      },
    }),
  }));
  return news.ids.length;
}

/**
 * For the import page, where the player looks everything over before it is saved. Without
 * `everything` it reads on until it meets matches that are here already.
 */
export async function readFromGem(
  player: Player,
  { everything, onProgress }: { everything: boolean; onProgress: (page: number, pages: number) => void },
): Promise<PasteImportResult> {
  const extension = await findExtension();
  const here = await matchesHere(player.user);
  const history = await readHistory(getGemPage, {
    isPlayer: (number) => !!number && number === (player.profile?.gemId || number),
    isKnown: (event) => !everything && allStored(matchesOf(toPayload([event], "", "")), here),
    onProgress,
  });
  checkAnswer(history, player.profile?.gemId);
  if (history.events.length === 0 && here.some(isFromGem)) throw new Refused("unreadable");
  return parseExtensionJson(JSON.stringify(toPayload(history.events, history.gemId, extension ?? "")));
}

/**
 * Looks at GEM once and saves what is new. Returns how many matches came in, or null if there was
 * no look: another tab is at it, or GEM didn't answer. What went wrong is in the state.
 *
 * Matches the player deleted stay away, unless they start `anew`.
 */
export async function lookAtGem(player: Player, { anew = false } = {}): Promise<number | null> {
  const who = player.user?.uid ?? GUEST;
  const once = async () => {
    showReading({ page: 0, pages: 0 });
    try {
      return await look(player, who, anew);
    } catch (e) {
      keepForGem(who, (memory) => ({ ...memory, triedAt: Date.now(), ...troubleIn(e) }));
      return null;
    } finally {
      showReading(null);
    }
  };
  if (!navigator.locks) return once();
  return await navigator.locks.request(`fab-gem:${who}`, { ifAvailable: true }, (free) => (free ? once() : null));
}
