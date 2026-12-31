import {
  FORMAT_PAGES,
  MIN_HERO_MATCHES,
  communityNumbers,
  formatSentences,
  heroMatches,
  heroPages,
  longDate,
  matchCount,
  percent,
  playerCount,
  winRate,
} from "@/lib/community-numbers";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { heroHref } from "@/lib/heroes";

export const dynamic = "force-static";

const SITE = "https://www.fabstats.net";
const { asOf, site, allTime } = communityNumbers;

const heroes = heroPages
  .filter((p) => heroMatches(p) >= MIN_HERO_MATCHES)
  .map(({ hero, numbers }) => {
    const all = numbers!.allTime.all;
    return `- [${hero.name}](${SITE}${heroHref(hero.name)}): ${percent(winRate(all))} win rate in ${matchCount(all.matches)}`;
  });

const TEXT = `# FaB Stats

> Free, fan-made match tracker and statistics site for the Flesh and Blood trading card game. It imports a player's match history from GEM (Game Event Manager), the official tournament system, and turns it into personal statistics, a leaderboard, and community meta data.

FaB Stats is free to use. An account is only needed to save matches. The hero pages, community meta, leaderboard, player search, stores, teams, leagues, docs, and daily games can be opened without one.

## Current numbers

As of ${longDate(asOf)}, ${playerCount(site.players)} have logged ${matchCount(site.matches)} on FaB Stats. The numbers per hero come from the ${allTime.all.players.toLocaleString("en-US")} players with a public profile and matches with a known hero: ${matchCount(allTime.all.matches)}, ${percent(allTime.all.winRate)} of them won. Players import their matches from GEM, the official system for in-person events, or add them by hand. These are not official tournament statistics.

${FORMAT_PAGES.map(({ slug, format }) => `### [${format} meta](${SITE}/meta/${slug})\n\n${formatSentences(format).join("\n")}`).join("\n\n")}

## Win rates and matchups of each hero

All time, all formats. Each page lists the hero's formats, the last months, and its matchups.

${heroes.join("\n")}

## Community

- [Heroes](${SITE}/heroes): win rate, matches, and matchups of every hero.
- [Community Meta](${SITE}/meta): which heroes are played most and win most, by format, event type, and period.
- [Matchup Matrix](${SITE}/matchups): hero against hero win rates from the community's imported matches.
- [Weekly Reports](${SITE}/meta/reports): what moved in the last 7 or 30 days.
- [Leaderboard](${SITE}/leaderboard): ELO rating (calculated by FaB Stats, not GEM's), win rate, most matches, streaks, event wins, Top 8s by event type, hero variety, hero loyalty, Armory, earnings, and more.
- [Event Archive](${SITE}/archive): Top 8 results from official major-event coverage.
- [Leagues](${SITE}/leagues), [Stores](${SITE}/stores), and [Teams](${SITE}/teams): community leagues with standings built from imported matches, store pages, and public team pages.
- [Tier List Maker](${SITE}/tierlist): build tier lists of heroes and cards, and share them.
- [Daily games](${SITE}/games): FaBdoku, Crossword, Hero Guesser, Matchup Mania, Connections, Timeline, Trivia, and Shadow Strike. New puzzles appear every day at midnight UTC.
- Discord bot: player stats, leaderboards, matchups, and daily game results in a Discord server.

## Personal statistics

- [GEM import](${SITE}/import): a browser extension (Chrome, Edge, Brave, Opera, and Firefox) with "Quick Sync" and "Export All", which from version 2.6 on can also bring in new matches by itself whenever FaB Stats is opened, a [bookmarklet](${SITE}/bookmarklet) that reads the whole history with one tap and also works on phones, copy and paste, or a file upload. Matches that are already saved are skipped. Heroes that GEM doesn't know can be added after the import, for many events at once. Matches that aren't in GEM can be added by hand.
- What it tracks: win rate, streaks, hero matchups, opponent records with nemesis and rival, events, venues, playoff finishes, and trends over time.
- [Season Wrapped](${SITE}/wrapped): the year in review as a booster pack, for each year with at least 5 matches. Up to nine cards tell about the record, main hero, best streak, rival, and the biggest result at a tournament, each as rare as the numbers are among all players, and the last card is a cold foil to share with a link of its own, a picture, or a video. In December and January the pack opens by itself on the home page. Anyone can open an example without an account.
- Achievements and Hero Mastery: badges for milestones, and a mastery level for every hero played.
- Public profiles: at www.fabstats.net/player/{username}. Profiles are public by default and can be set to friends only or private in Settings. [Player search](${SITE}/search).

## How the numbers work

- Win rate is wins divided by wins, losses, and draws. Byes don't count.
- People who keep track of their matches win more than half of them, so compare a hero's win rate with the average of all heroes, not with 50%. Matchups count for both sides, so there 50% is even.
- The Win Rate leaderboard needs at least 100 matches.
- Formats: Classic Constructed, Silver Age, Blitz, Living Legend, Golden Age, Draft, Sealed, Clash, and Ultimate Pit Fight.

## More

- [Docs](${SITE}/docs)
- [Changelog](${SITE}/changelog)
- [Terms of Service](${SITE}/terms)
- [Privacy Policy](${SITE}/privacy)
- Email: ${SUPPORT_EMAIL}
- Built by [azoni](https://azoni.ai)

Flesh and Blood is a registered trademark of Legend Story Studios (LSS). FaB Stats is a fan-made tool and is not produced, endorsed, supported, or affiliated with Legend Story Studios.
`;

export const GET = () => new Response(TEXT, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
