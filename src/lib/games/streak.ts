/**
 * The days on which at least one daily game was finished, and how many of them in a row. Here it's what
 * this browser knows; signed-in players have their days on the server too (activity.ts).
 */
import { GAMES } from "@/lib/games";
import { getDateOffset, getTodayDateStr } from "@/lib/games/date";
import { completedOn } from "@/lib/games/saved";

const KEY = "games-played-days";

interface Note {
  /** Whose days they are, null as long as nobody has signed in here */
  uid: string | null;
  days: string[];
}

function readNote(): Note {
  try {
    const note = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(note?.days)) return { uid: note.uid ?? null, days: note.days };
  } catch {
    // Storage blocked or not ours
  }
  return { uid: null, days: [] };
}

/** Finished games of the last week, the results are still there */
function daysWithResults(): string[] {
  try {
    return Object.keys(localStorage).flatMap((key) => {
      const day = key.slice(-10);
      return GAMES.some(({ slug }) => key === `${slug}-${day}` && completedOn(slug, day)) ? [day] : [];
    });
  } catch {
    return [];
  }
}

/**
 * All days on which a daily game was finished in this browser, oldest first. `uid` is null for a guest.
 * What a guest has played goes to the first account that signs in, but never one account's days to another.
 */
export function playedDays(uid: string | null): string[] {
  const note = readNote();
  const isSomebodyElses = !!uid && !!note.uid && note.uid !== uid;
  return [...new Set([...(isSomebodyElses ? [] : note.days), ...daysWithResults()])].sort();
}

/** Writes days down for good. The games throw their results away after a week, and no streak got past that. */
export function rememberDays(days: string[], uid: string | null): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid: uid ?? readNote().uid, days } satisfies Note));
  } catch {
    // Storage full or blocked
  }
}

/**
 * Days in a row up to now. Today counts if it's among them, and if it isn't yet, nothing is lost:
 * the streak only breaks when a whole day was missed.
 */
export function computeStreakFromDates(dates: Iterable<string>): number {
  const days = new Set(dates);
  const today = getTodayDateStr();
  let day = days.has(today) ? today : getDateOffset(today, -1);
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day = getDateOffset(day, -1);
  }
  return streak;
}
