/** Splitting "event | round" texts. All event names here are made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitNotes } from "../src/lib/match-notes";

test("the round is found from the right, the rating change is ignored", () => {
  const cases: [string | undefined, string, string][] = [
    ["Friday Armory | Round 3", "Friday Armory", "Round 3"],
    ["Friday Armory | Top 8", "Friday Armory", "Top 8"],
    ["Friday Armory | Round P2", "Friday Armory", "Round P2"],
    ["Friday Armory | Playoff", "Friday Armory", "Playoff"],
    ["Season 9 | Skirmish", "Season 9", "Skirmish"],
    ["PQ Example Town | Round 1 | Rating: +12", "PQ Example Town", "Round 1"],
    ["PQ Example Town | Round Top 8 | Rating: -4", "PQ Example Town", "Round Top 8"],
    ["Friday Armory | Rating: +3", "Friday Armory", ""],
    ["SUN | 2:00PM | Blitz | Round 1", "SUN | 2:00PM | Blitz", "Round 1"],
    ["SUN | 5:00PM | Sealed | Finals | Rating: +5", "SUN | 5:00PM | Sealed", "Finals"],
    ["Friday Armory", "Friday Armory", ""],
    ["Round 1", "Round 1", ""],
    ["Friday Armory | something else", "Friday Armory", "something else"],
    ["", "", ""],
    [undefined, "", ""],
  ];
  for (const [notes, event, round] of cases) assert.deepEqual(splitNotes(notes), { event, round }, String(notes));
});
