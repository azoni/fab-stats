import assert from "node:assert/strict";
import test from "node:test";
import { getDateOffset } from "../src/lib/games/date";
import { getHeroByName } from "../src/lib/heroes";
import pairs from "../src/lib/matchupmania/pairs-2026-12.json";
import { generateDailyMatchups, TOTAL_ROUNDS } from "../src/lib/matchupmania/puzzle-generator";
import type { MatchupRound } from "../src/lib/matchupmania/types";

const YEAR = Array.from({ length: 365 }, (_, i) => generateDailyMatchups(getDateOffset("2027-01-01", i)));
const pairOf = ({ hero1, hero2 }: MatchupRound) => [hero1, hero2].sort().join(" / ");
const difference = ({ hero1WinRate, hero2WinRate }: MatchupRound) => Math.abs(hero1WinRate - hero2WinRate);

test("every day has ten rounds with twenty different heroes", () => {
  for (const rounds of YEAR) {
    assert.equal(rounds.length, TOTAL_ROUNDS);
    const heroes = rounds.flatMap(({ hero1, hero2 }) => [hero1, hero2]);
    assert.equal(new Set(heroes).size, 2 * TOTAL_ROUNDS);
    for (const hero of heroes) assert.ok(getHeroByName(hero), hero);
  }
});

test("the rounds get closer, and even the last one has a better side", () => {
  for (const rounds of YEAR) {
    rounds.slice(1).forEach((round, i) => assert.ok(difference(round) <= difference(rounds[i])));
    assert.ok(difference(rounds[TOTAL_ROUNDS - 1]) >= 7.9);
  }
});

test("a matchup rests for weeks, and every one gets its turn", () => {
  const last = new Map<string, number>();
  YEAR.forEach((rounds, day) => {
    for (const pair of rounds.map(pairOf)) {
      if (last.has(pair))
        assert.ok(day - last.get(pair)! >= 20, `${pair} was back after ${day - last.get(pair)!} days`);
      last.set(pair, day);
    }
  });
  assert.equal(last.size, pairs.length);
});

// The same rounds for everybody, and the ones people have played stay. Newer numbers need an era of
// their own, see puzzle-generator.ts.
test("rounds stay what they are", () => {
  const ends = (day: string) => {
    const rounds = generateDailyMatchups(day);
    return [rounds[0], rounds[TOTAL_ROUNDS - 1]].map(
      ({ hero1, hero1WinRate, hero2, hero2WinRate, totalGames }) =>
        `${hero1} ${hero1WinRate} : ${hero2WinRate} ${hero2}, ${totalGames} games`,
    );
  };
  assert.deepEqual(ends("2027-01-01"), [
    "Lyath Goldmane, Vile Savant 9.4 : 81.3 Arakni, Marionette, 32 games",
    "Oscilio, Scion of the Third Age 54.1 : 44.4 Aurora, Emissary of Lightning, 259 games",
  ]);
  assert.deepEqual(ends("2027-01-05"), [
    "Arakni, Huntsman 84.1 : 15.9 Aurora, Legacy of Tempest, 44 games",
    "Gravy Bones, Shipwrecked Looter 56.3 : 42.5 Rhinar, Reckless Rampage, 87 games",
  ]);
  assert.deepEqual(ends("2027-06-30"), [
    "Kayo 19.5 : 80.5 Valda Brightaxe, 41 games",
    "Marlynn, Treasure Hunter 40.9 : 59.1 Verdance, Thorn of the Rose, 44 games",
  ]);
});
