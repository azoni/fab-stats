import { TIMELINE_ITEMS } from "./item-bank";
import { dealer, DEALT_FROM } from "@/lib/games/deal";
import { dateToSeed, mulberry32, seededPick } from "@/lib/games/seeded-random";
import type { TimelineItem } from "./types";

export const ITEMS_PER_GAME = 5;
export const STARTING_LIVES = 3;

/** New events go to the end of the bank, and into an era of their own (see `dealer()`). */
const FIRST_ITEMS = TIMELINE_ITEMS.slice(0, 271).map(({ id }) => id);

const deal = dealer({
  eras: [{ from: DEALT_FROM, keys: FIRST_ITEMS }],
  perDay: ITEMS_PER_GAME,
  before: (dateStr) => seededPick(FIRST_ITEMS, ITEMS_PER_GAME, mulberry32(dateToSeed(dateStr))),
  seed: 2,
});

export function generateDailyTimeline(dateStr: string): TimelineItem[] {
  return deal(dateStr).map((today) => TIMELINE_ITEMS.find(({ id }) => id === today)!);
}
