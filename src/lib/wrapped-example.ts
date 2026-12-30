import { finishScore } from "./big-finishes";
import type { WrappedStats } from "./wrapped";

/** A made-up year, for the example pack that visitors can open. The pictures of the pack in
 *  `public/wrapped` show the same one. */
export const EXAMPLE_NAME = "Your Name";

export const EXAMPLE_YEAR: WrappedStats = {
  totalMatches: 128,
  totalEvents: 34,
  dateRange: { first: "2026-01-03", last: "2026-12-20" },
  record: { wins: 79, losses: 47, draws: 2, winRate: 61.7 },
  daysPlayed: 34,
  heroesPlayed: 5,
  heroes: [
    { name: "Aurora, Emissary of Lightning", matches: 71, wins: 46 },
    { name: "Dash I/O", matches: 22, wins: 13 },
    { name: "Cindra, Dracai of Retribution", matches: 18, wins: 10 },
    { name: "Verdance, Thorn of the Rose", matches: 11, wins: 6 },
    { name: "Gravy Bones, Shipwrecked Looter", matches: 6, wins: 4 },
  ],
  opponents: 83,
  mostPlayedHero: { name: "Aurora, Emissary of Lightning", matches: 71, winRate: 64.8 },
  bestHero: { name: "Gravy Bones, Shipwrecked Looter", matches: 6, winRate: 66.7 },
  rival: { name: "Your Rival", matches: 7, wins: 4, losses: 3 },
  nemesis: null,
  longestWinStreak: 9,
  winStreakDates: { from: "2026-06-06", to: "2026-06-13" },
  longestLossStreak: 4,
  formatBreakdown: [
    { name: "Classic Constructed", count: 74, winRate: 60.8 },
    { name: "Silver Age", count: 31, winRate: 64.5 },
    { name: "Draft", count: 23, winRate: 60.9 },
  ],
  homeVenue: { name: "Your Store", matches: 58, winRate: 62.1 },
  stores: 6,
  eventTypeBreakdown: [],
  monthlyData: [9, 8, 14, 10, 12, 21, 6, 9, 13, 11, 8, 7].map((matches, i) => ({
    month: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[i],
    matches,
    wins: 0,
    winRate: 0,
  })),
  bestMonth: null,
  busiestMonth: { month: "Jun", matches: 21 },
  playoffAppearances: { top8: 5, top4: 3, finals: 2, titles: 1 },
  bigFinishes: [
    {
      result: "top8",
      eventType: "The Calling",
      event: "Calling Rathe",
      eventName: "Calling Rathe",
      date: "2026-06-06",
      format: "Classic Constructed",
      hero: "Cindra, Dracai of Retribution",
      wins: 11,
      losses: 4,
      draws: 0,
      score: finishScore("top8", "The Calling"),
    },
  ],
  finishScore: finishScore("top8", "The Calling"),
  bigEventShare: 0.4,
};
