import assert from "node:assert/strict";
import test from "node:test";
import { seasonRange, seasonState, seasonWeekCount } from "../src/lib/season-dates";
import type { Season } from "../src/types";

const season = { startDate: "2027-01-02", endDate: "2027-01-24" } as Season;

test("a season's dates decide whether it is coming, running or over", () => {
  assert.equal(seasonState(season, "2027-01-01"), "soon");
  assert.equal(seasonState(season, "2027-01-02"), "live");
  assert.equal(seasonState(season, "2027-01-24"), "live");
  assert.equal(seasonState(season, "2027-01-25"), "over");
});

test("the same event dates count in every time zone", () => {
  const before = process.env.TZ;
  try {
    for (const zone of ["America/Los_Angeles", "Europe/Berlin", "Pacific/Auckland"]) {
      process.env.TZ = zone;
      assert.deepEqual(seasonRange(season), { sinceDate: "2027-01-01", untilDate: "2027-01-25" }, zone);
      assert.equal(seasonWeekCount(season), 4, zone);
    }
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
