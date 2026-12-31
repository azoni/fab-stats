// Rolling-window date helpers shared by the leaderboard writer, the meta
// aggregations and the Netlify compactor. Kept free of Firebase imports so
// server-side code can pull them in without dragging the client SDK along.

/** Local YYYY-MM-DD string for N days ago */
export function localDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Get ISO date string (YYYY-MM-DD) for 7 days ago (rolling week) */
export function getWeekStart(): string {
  return localDateStr(7);
}

/** Get ISO date string (YYYY-MM-DD) for 30 days ago (rolling month) */
export function getMonthStart(): string {
  return localDateStr(30);
}

// An entry's weekly and monthly numbers belong to the day they were counted on. The compactor counts
// them every day; these two allow it a late run, and the reader another time zone.
const SLACK_DAYS = 2;

/** Whether weekly numbers counted from this day on are still about the last 7 days. */
export function isThisWeek(weekStart: string | undefined): boolean {
  return !!weekStart && weekStart >= localDateStr(7 + SLACK_DAYS);
}

/** Whether monthly numbers counted from this day on are still about the last 30 days. */
export function isThisMonth(monthStart: string | undefined): boolean {
  return !!monthStart && monthStart >= localDateStr(30 + SLACK_DAYS);
}

/** The end of a window that runs until now. Tomorrow, because event dates can be
 *  a timezone ahead of the reader. Without an end, events saved with a mistyped
 *  year (2065) would count as this week. */
export function getWindowEnd(): string {
  return localDateStr(-1);
}
