/**
 * Brings new matches from GEM by itself. The browser extension fetches the player's pages with
 * their own sign-in (gem-extension.ts), gem-reader.ts reads them, and what is new gets saved
 * like any other import.
 *
 * It only adds matches, and only to the account whose GEM number the pages show.
 */
import type { User } from "firebase/auth";
import type { Achievement, MatchRecord, UserProfile } from "@/types";
import { bringAlong, newAchievementsIn, resultsAt } from "@/lib/after-import";
import { getMatchesByUserId, importMatchesFirestore } from "@/lib/firestore-storage";
import { findExtension, GemError, getGemPage } from "@/lib/gem-extension";
import { allStored, isSeen, matchesOf, remember, whatToImport } from "@/lib/gem-news";
import { parseExtensionJson, type PasteImportResult } from "@/lib/gem-paste-import";
import { readHistory, toPayload, type GemEvent, type GemHistory } from "@/lib/gem-reader";
import { getGemState, keepForGem, showReading, showSigningIn, type Trouble } from "@/lib/gem-update-state";
import { getDeletedMatches } from "@/lib/match-recycle-bin";
import { forgetMatches, getStoredMatches, loadMatches } from "@/lib/match-store";
import { getAllMatches, importMatchesLocal } from "@/lib/storage";

/** Without a user it's a guest, whose matches are in the browser. */
export interface Player {
  user: User | null;
  profile: UserProfile | null;
}

const GUEST = "guest";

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

/** Whether this is the player's own history, and all of what was asked for. */
function checkAnswer({ gemId, missedPages }: Pick<GemHistory, "gemId" | "missedPages">, own?: string): void {
  // With a page missing, the next look would stop before the gap and never fill it
  if (missedPages > 0) throw new Refused("no-answer");
  if (!gemId) throw new Refused("unreadable");
  if (own && own !== gemId) throw new Refused("other-player", gemId);
}

async function matchesHere(user: User | null): Promise<MatchRecord[]> {
  if (!user) return getAllMatches();
  if (!getStoredMatches(user.uid)) await loadMatches(user.uid, getMatchesByUserId);
  return getStoredMatches(user.uid) ?? [];
}

async function save({ user, profile }: Player, matches: Parameters<typeof importMatchesFirestore>[1], gemId: string) {
  const before = await matchesHere(user);
  if (!user) {
    importMatchesLocal(matches);
    forgetMatches(GUEST);
    const known = new Set(before.map((m) => m.id));
    return { ids: getAllMatches().flatMap((m) => (known.has(m.id) ? [] : [m.id])), achievements: [] };
  }
  const saved = await importMatchesFirestore(user.uid, matches);
  await loadMatches(user.uid, getMatchesByUserId);
  const after = getStoredMatches(user.uid) ?? [];
  const ids = new Set(saved.added);
  const added = after.filter((m) => ids.has(m.id));
  let achievements: Achievement[] = [];
  if (profile && saved.added.length + saved.completed > 0) {
    achievements = await newAchievementsIn(user.uid, before, after).catch(() => []);
    // The feed hears about an event when it's over, not after every round
    const over = added.filter((m) => !m.dateGuessed);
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
  }
  return { ids: saved.added, achievements: achievements.map((a) => a.name) };
}

async function look(player: Player, who: string, anew: boolean): Promise<number> {
  const { memory } = getGemState();
  const { gemId: before } = memory;
  const seen = (!anew && memory.seen) || {};
  const own = player.profile?.gemId || before;
  const extension = await findExtension();
  // Marked, so that it can be counted how many matches come in this way
  const drafts = (events: GemEvent[], gemId = "") => matchesOf(toPayload(events, gemId, `${extension} auto`));
  let progress = 0;
  const { events, gemId, missedPages } = await readHistory(getGemPage, {
    isPlayer: (number) => !!number && number === (own || number),
    isKnown: async (event) => isSeen(event, seen) || allStored(drafts([event]), await matchesHere(player.user)),
    onProgress: (page, pages) => {
      if (page > progress) showReading({ page: (progress = page), pages });
    },
  });
  checkAnswer({ gemId, missedPages }, own);

  const fresh = drafts(
    events.filter((event) => !isSeen(event, seen)),
    gemId,
  );
  let news = { ids: [] as string[], achievements: [] as string[] };
  if (fresh.length > 0) {
    const stored = await matchesHere(player.user);
    const askBin = player.user && !anew && !allStored(fresh, stored);
    const deleted = askBin ? await getDeletedMatches(player.user!.uid) : [];
    const matches = whatToImport(fresh, stored, deleted);
    if (matches.length > 0) news = await save(player, matches, gemId);
  }
  const now = Date.now();
  showSigningIn(false);
  keepForGem(who, (memory) => ({
    ...memory,
    trouble: undefined,
    otherGemId: undefined,
    gemId,
    checkedAt: now,
    triedAt: now,
    seen: remember(events, memory.seen ?? {}),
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
  const stored = everything ? [] : await matchesHere(player.user);
  const { events, gemId, missedPages } = await readHistory(getGemPage, {
    isPlayer: (number) => !!number && number === (player.profile?.gemId || number),
    isKnown: (event) => allStored(matchesOf(toPayload([event], "", "")), stored),
    onProgress,
  });
  checkAnswer({ gemId, missedPages }, player.profile?.gemId);
  return parseExtensionJson(JSON.stringify(toPayload(events, gemId, extension ?? "")));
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
