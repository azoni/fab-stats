import type { Season } from "@/types";
import { getDateOffset } from "./games/date";
import { localDateStr } from "./rolling-windows";

/** Where a season stands. Its dates decide, so nobody has to switch it on or off. */
export function seasonState(season: Season, today = localDateStr(0)): "soon" | "live" | "over" {
  if (today < season.startDate) return "soon";
  return today > season.endDate ? "over" : "live";
}

/** The event dates that count: a day more on both sides, because GEM's dates can be a time zone off. */
export function seasonRange(season: Season): { sinceDate: string; untilDate: string } {
  return { sinceDate: getDateOffset(season.startDate, -1), untilDate: getDateOffset(season.endDate, 1) };
}

export function seasonWeekCount(season: Season): number {
  let weeks = 0;
  for (let day = season.startDate; day <= season.endDate; day = getDateOffset(day, 7)) weeks++;
  return weeks;
}
