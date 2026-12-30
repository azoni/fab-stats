// Keeps the comparison in the Wrapped packs up to date: "More Top 8s than 90% of players", and with
// it the rarity of every card. Whoever imports matches is counted again within minutes.
//
// Runs in December and January, while people look back on the year. After that the last count stays
// (community/_wrapped_<year>). The first steps of a season count everybody, which takes a few hours.

import type { Config } from "@netlify/functions";
import { getAdminDb } from "./firebase-admin.ts";
import { countYears } from "./lib/wrapped-count.ts";

export default async function handler() {
  const result = JSON.stringify(await countYears(getAdminDb()));
  console.log("[wrapped-ranks]", result);
  return new Response(result);
}

// Every 10 minutes, offset from the other scheduled functions.
export const config: Config = {
  schedule: "3,13,23,33,43,53 * * 1,12 *",
};
