# FaB Stats

Free match tracking and community stats for the [Flesh and Blood](https://fabtcg.com) (FaB) trading card game. It's live at **[fabstats.net](https://www.fabstats.net)**.

[![The FaB Stats home page, showing 3,976 players and 1.7 million matches](docs/images/home.jpg)](https://www.fabstats.net)

Players import their tournament history and see their win rates, their rankings and how they do against each hero (the character a deck is built around). Together, those matches show which heroes the site's players use and how often each one wins.

On December 10, 2026, the site had 3,976 registered players and 1.7 million match records, counting a match twice when both players added it. It's in beta, and its win rates cover only the matches players add, not every tournament.

This is a one-person project. I design, build and run it, and I write most of the code with Claude. The first commit was on February 23, 2026.

## What it does

- **Imports a whole history.** The browser extension ([Chrome](https://chromewebstore.google.com/detail/fab-stats-gem-exporter/kcaaaibikofempdbphoeeljdbjakhmjh), [Firefox](https://addons.mozilla.org/firefox/addon/fab-stats-gem-exporter/)) reads a player's matches from GEM, the game's official tournament site. Pasted text, uploaded files and a bookmarklet work too. Players review the matches before anything is saved.
- **Compares heroes.** The matchup matrix shows how heroes do against each other, in a player's own matches or across everyone on the site.
- **Ranks players.** The [rankings](https://www.fabstats.net/leaderboard) cover win rates, streaks, event wins and more. There are also achievements, teams and leagues.
- **Answers questions with AI.** A beta [assistant](https://www.fabstats.net/insights) built on Claude answers signed-in players' questions about their own matches, site-wide hero stats and card rules.
- **Runs daily games.** [Nine puzzles](https://www.fabstats.net/games) change every day and need no account.
- **Works in Discord.** A bot looks up players, cards and matchups.

## How it's built

Pages are static files, so there's no application server to run. Each player's browser works out that player's own stats. Netlify functions run the assistant and the scheduled jobs, which prepare shared data such as the rankings and the game store pages.

```mermaid
flowchart LR
  gem["GEM<br>official tournament site"] -->|browser extension| app["FaB Stats<br>in the player's browser"]
  app <-->|matches, profiles| db[("Firestore<br>database")]
  app <-->|questions, answers| ai["Assistant<br>Claude and five tools"]
  ai <-->|stats, question log| db
  jobs["Scheduled jobs"] <-->|rankings, stores| db
  bot["Discord bot"] <-->|stats, linked accounts| db
```

It uses Next.js 16, React 19, TypeScript, Tailwind CSS 4, Firebase Auth and Firestore, Netlify Functions and Edge Functions, and Neo4j, whose vector index finds players by play style.

## How AI is used

**In the product.** The assistant ([code](netlify/functions/lib/agent)) runs on Claude. Code does the math, and Claude explains the result:

- It has five read-only tools: search card text and the site's docs by meaning, look up a card, read site-wide hero stats, read the player's overall record, and read their record in one matchup.
- Claude gets each win rate and record together with the number of matches it's based on.
- It can open only the signed-in player's own matches. The player's ID comes from the sign-in, never from the question or from Claude.
- It's told to state only numbers a tool returned, and to say when it has no data. That's an instruction, not a guarantee. When it looks up cards or documents, up to eight of them are listed under the answer as sources.
- Each player gets 10 questions a day by default, and each question gets at most five rounds of tool calls.

Claude also reads screenshots. A player uploads a picture of an event's results, Claude turns it into text, and the player checks the matches before saving them. Questions, the stats needed to answer them and these pictures go to Anthropic, the company that runs Claude.

**To build it.** I decide what gets built and what goes live. By October 26, 2026, Claude had co-written 1,327 of the project's 1,415 commits, not counting merges, and OpenAI's Codex had written another 32. You can check the counts in a copy of the project:

```bash
git log 06e7cac --no-merges --oneline | wc -l
git log 06e7cac --no-merges -i --grep="co-authored-by: claude" --oneline | wc -l
git log 06e7cac --no-merges --author=Codex --oneline | wc -l
```

[`CLAUDE.md`](CLAUDE.md) gives Claude the project's rules, including [how to add new cards](CLAUDE.md#frozen-daily-game-pools--card-package-bumps) without changing old puzzles.

## Design decisions

- **New cards don't change old puzzles.** Some daily games work out each answer from the date and the card list, so adding cards would change past puzzles. Those games use [a saved copy of the card list](src/lib/games/frozen-pool.ts), picked by the puzzle's date. [A script](scripts/verify-frozen-pool.ts), run before new cards go live, rebuilds the past puzzles to confirm nothing moved.
- **Importing again skips matches it recognizes.** Each match gets a fingerprint that includes its event's name and date. Those can change between imports, so matches from the extension also get [a second key](https://github.com/azoni/fab-stats/blob/7ad437d/src/lib/firestore-storage.ts#L61-L74) that uses GEM's event ID instead.
- **The home page no longer reads every player's full record.** A signed-out visit used to read every public player record, about 2,300 of them, and take 15 to 20 seconds. Now a scheduled job prepares a short summary in advance. In three first-time test visits on December 11, 2026, the most-played heroes appeared within 2 seconds.

## Run it locally

You need Node.js 20.19 or later.

```bash
git clone https://github.com/azoni/fab-stats.git
cd fab-stats
npm ci
cp .env.example .env.local
```

Put any text in the six `NEXT_PUBLIC_FIREBASE_` values in `.env.local`, then start the site:

```bash
npm run dev
```

That's enough to look around and play eight of the nine daily games. Accounts and community data need the values from your own Firebase project. The assistant also needs the Netlify CLI, a Firebase service account and an Anthropic API key.

The code is public to read and try out, but it isn't open source, so please ask before reusing it.

---

Built and run by [Charlton Smith](https://azoni.ai). FaB Stats is fan-made and isn't affiliated with or endorsed by Legend Story Studios, which owns the Flesh and Blood trademark and the card names, text and artwork used here.
