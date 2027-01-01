/**
 * Writes the pairs of heroes that Matchup Mania asks about, with what the community's matches say
 * about them, to src/lib/matchupmania/pairs-<month>.json. The month is the last one that is over.
 *
 *   npm run numbers && npx tsx scripts/gen-matchup-pairs.ts
 *
 * A file that people have played with stays as it is. New numbers are a new file, with a line of its
 * own in `ERAS` (src/lib/matchupmania/puzzle-generator.ts) and a first day in the future.
 */
import { existsSync, writeFileSync } from "node:fs";
import { communityNumbers } from "../src/lib/community-numbers";
import { getHeroByName } from "../src/lib/heroes";
import type { Pair } from "../src/lib/matchupmania/types";

const MIN_GAMES = 30;
/** In percentage points */
const MIN_DIFFERENCE = 8;
/** In standard errors. Below that the better side is a matter of luck, and the right answer too. */
const MIN_SURE = 1;

const isClear = ([, , wins1, wins2, draws]: Pair) => {
  const games = wins1 + wins2 + draws;
  const difference = Math.abs(wins1 - wins2);
  return (
    games >= MIN_GAMES &&
    (difference / games) * 100 >= MIN_DIFFERENCE &&
    difference / Math.sqrt(wins1 + wins2) >= MIN_SURE
  );
};

const pairs = communityNumbers.heroes
  .flatMap(({ hero, matchups }) => (matchups.all ?? []).map(([other, ...results]): Pair => [hero, other, ...results]))
  .filter((pair) => pair[0] < pair[1] && getHeroByName(pair[0]) && getHeroByName(pair[1]) && isClear(pair))
  .sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1));

const month = new Date(Date.parse(`${communityNumbers.asOf.slice(0, 7)}-01`) - 1).toISOString().slice(0, 7);
const file = `src/lib/matchupmania/pairs-${month}.json`;
if (existsSync(file)) throw new Error(`${file} is there already, and people may have played with it`);
writeFileSync(file, `[\n${pairs.map((pair) => JSON.stringify(pair)).join(",\n")}\n]\n`);
console.log(`${file}: ${pairs.length} pairs of ${new Set(pairs.flatMap(([a, b]) => [a, b])).size} heroes`);
