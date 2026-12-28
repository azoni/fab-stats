import assert from "node:assert/strict";
import test from "node:test";
import { getDateOffset, getTodayDateStr, getYesterdayDateStr } from "../src/lib/games/date";

/** Runs `check` as if the computer stood in each of these time zones. */
function everywhere(check: (zone: string) => void) {
  const before = process.env.TZ;
  try {
    for (const zone of ["America/Los_Angeles", "UTC", "Europe/Berlin", "Australia/Sydney", "Pacific/Auckland"]) {
      process.env.TZ = zone;
      check(zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

test("the day before a puzzle is the same in every time zone", () => {
  everywhere((zone) => {
    // December: New Zealand is 13 hours ahead of UTC, the case that broke the streaks there
    assert.equal(getDateOffset("2026-12-28", -1), "2026-12-27", zone);
    assert.equal(getDateOffset("2026-07-15", -1), "2026-07-14", zone);
    assert.equal(getDateOffset("2027-01-01", -1), "2026-12-31", zone);
    assert.equal(getDateOffset("2028-03-01", -1), "2028-02-29", zone);
    // The days on which clocks change in America, Europe and New Zealand
    for (const day of ["2026-03-09", "2026-11-02", "2026-03-30", "2026-10-26", "2026-04-06", "2026-09-28"]) {
      assert.equal(getDateOffset(getDateOffset(day, -1), 1), day, `${zone} ${day}`);
    }
  });
});

test("today and yesterday are UTC days", () => {
  everywhere((zone) => {
    const today = new Date().toISOString().slice(0, 10);
    assert.equal(getTodayDateStr(), today, zone);
    assert.equal(getYesterdayDateStr(), getDateOffset(today, -1), zone);
  });
});
