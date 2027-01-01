// Canonical daily-game date helpers. UTC on purpose: every player must see the
// same puzzle reset at the same instant, so never use the local-time getters.
//
// These used to live in lib/fabdoku/puzzle-generator.ts (which still
// re-exports them), but that module statically loads the frozen game pools
// and the card manifest, so date-only callers (profiles, The Understack)
// import from here instead.

/** Get today's date string in YYYY-MM-DD format (UTC so puzzle resets at the same time for all players). */
export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Get yesterday's date string in YYYY-MM-DD format (UTC). */
export function getYesterdayDateStr(): string {
  return getDateOffset(getTodayDateStr(), -1);
}

/** The date `days` after a YYYY-MM-DD date (before it with a minus). Reckoned in UTC: with local
 *  time the day before came out one day too early in New Zealand, and no streak ever grew there. */
export function getDateOffset(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Jan 1" for 2027-01-01 */
export function dayName(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
