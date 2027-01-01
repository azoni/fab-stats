# FaB Stats

Flesh and Blood TCG stats tracker with daily minigames. Built for fabstats.net.

## Quick Reference

```bash
npx tsc --noEmit          # Type check — run after every change
npm test                  # Unit tests (scripts/*.test.ts) — CI runs these and the type check
npm run build             # Full build (extension zip + Next.js static export)
npm run numbers           # Counts the community's numbers for the hero and format pages anew, and in December and January copies the comparison for Wrapped (Netlify does it before each build)
npm run dev               # Dev server (without the Netlify functions: other players' matches stay empty)
npm run lint              # ESLint
npm run format            # Prettier — format all src files
npm run format:check      # Check formatting without writing
```

**Path aliases:** `@/*` → `./src/*`

## Stack

- Next.js 16 static export (`output: 'export'`), deployed on Netlify
- Firebase/Firestore for data, Firebase Auth
- Tailwind CSS v4, React 19
- `@flesh-and-blood/cards` npm package for card data + images
- OG images: satori + resvg-js in Netlify serverless functions
- Discord bot companion: `fab-stats-bot/` (discord.js 14, separate repo)

## Rules — Do This

- **Always use UTC for game dates.** `getTodayDateStr()` from `src/lib/games/date.ts` is canonical (re-exported by `src/lib/fabdoku/puzzle-generator.ts`, but import from `games/date` unless you also need the puzzle pools — the generator drags the frozen pools + card manifest along). Use `getUTCFullYear()`, `getUTCMonth()`, `getUTCDate()` — never local-time variants for game logic. The day before a puzzle is `getDateOffset(date, -1)` from the same file.
- **Run `npx tsc --noEmit` after every change.** It catches most bugs in ~5 seconds.
- **Use the ref pattern for callbacks in useEffect.** Keep `react-hooks/exhaustive-deps` clean — `npm run lint` flags violations (Next 16 no longer lints during `next build`, and CI doesn't lint either, so lint drift ships silently unless you run it). If a callback is used inside a useEffect, access it via a ref:
  ```tsx
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => { fnRef.current(); }, [dep]);
  ```
- **Keep PRs focused.** One feature or fix per branch. Branch naming: `feature/description` or `fix/description`.
- **Read a match's event and round with `splitNotes()`** from `src/lib/match-notes.ts`. Notes look like `Event | Round 3`, but some stores put ` | ` in their event names, and CSV files add a rating behind the round.
- **Ask `eventFinish()` how far a player got and `inOrderPlayed()` for the order of matches** (both in `src/lib/stats.ts`). Lists that worked these out themselves disagreed with each other.
- **Venues and stores:** show a match's venue with `getMatchVenue()`. `storeName()` tells a store from an event title or a prize text, `slugifyStoreName()` gives its address (`src/lib/venue-normalize.ts`, also used by the server functions). After a change of these rules count up `RULES` in `netlify/functions/store-aggregator.mts`, or the store pages keep the old ones for up to a day.
- **The player's own matches change only through `useMatches()`.** It shares one list between all pages and brings the leaderboard entry, the community matchups and the opponent's record along. Code outside it that writes matches (imports, restores, accepted heroes) calls `forgetMatches(uid)` from `src/lib/match-store.ts`, or the pages go on showing the old list. Count different opponents with `countOpponents()` and sort matches by opponent with `groupByOpponent()` (`src/lib/opponent-groups.ts`): people rename themselves.
- **The player's own matches and profile are read with one plain request** (`src/lib/firestore-direct.ts`): Firestore's client needs seconds of a phone's time for a long list. Only that client knows a change made without a connection, so every write of them goes through `sent()` (`src/lib/unsent.ts`), which leaves a mark until it has arrived; with a mark the page asks the client. A list that couldn't be loaded shows `MatchesTrouble`, never "no matches".
- **Filters in the page address:** read them with `useAddress()` and change them with `changeAddress()` (`src/hooks/useAddress.ts`). `useSearchParams()` follows one render late, so a field bound to it loses what is being typed. Text and date fields keep the typed text themselves and hand it on, as in `MatchFilters.tsx` and `DateFilter.tsx`.
- **Community matchups:** the `heroMatchups` counters only add up. Every import, edit and deletion goes through `tallyMatchups()` in `src/lib/hero-matchup-data.ts`, so what was counted once can be taken out again.
- **Shared counters move together with what they count, in one batch:** `memberCount` with the member entry, `kudosCounts` with the kudos that its field `last` names. `firestore.rules` refuses anything else.
- **Share cards** become pictures with `src/lib/share-image.ts`, which knows Safari's habits. Call `copyCardImage()` right in the click handler with nothing awaited before it, or Safari refuses the clipboard. Enlarge a trophy with `zoom`, not with a transform: Safari would draw it small and blow that up.
- **Check Netlify redirect rules** when adding new dynamic routes. Static export needs explicit `[[redirects]]` in `netlify.toml` for any `/route/*` pattern (see `/team/*`, `/group/*`, `/player/*` as examples). Without one the address answers 404.
- **What search engines and AI assistants should know has to be in the HTML.** Most of them don't run JavaScript. Community numbers for server components come from `src/lib/community-numbers.ts`; hand a client component the few it needs as props, or the whole file lands in the browser. A new public page belongs in `src/app/sitemap.ts`, and one that waits for the sign-in check gets a text with `PageWithText`. Hero pages: `heroHref()`.

## Rules — Don't Do This

- **NEVER commit directly to main.** Always use feature/fix branches → PR → merge.
- **NEVER change the FaBdoku seeded random hash** in `src/lib/fabdoku/seeded-random.ts`. It uses the original Java-style hash. Changing it breaks all historical puzzles. Newer games use Fibonacci hashing in `src/lib/games/seeded-random.ts`.
- **NEVER commit `.env` or credentials files.**
- **Don't add features nobody asked for.** Check user feedback before building. An earlier AI chatbot was removed because zero users requested it.
- **Don't use `getFullYear()`, `getMonth()`, `getDate()`** for game dates — these return local timezone values and cause different puzzles for different timezones.

## Architecture

### Data Model

- **Public data:** `leaderboard/{userId}` — used by OG image function. Others can read an entry only while its player is public, so every query filters `isPublic` (and `hideFromGuests` for guests)
- **Weekly and monthly numbers** of a leaderboard entry are only true for the day they were counted on, and an entry is only written on its player's visit. So the compactor counts them again every day for the snapshot (`countRecent()` in `recent-numbers.ts`, shared with the client), and `sanitizeEntries()` sets outdated ones to 0. Pages ask for `weeklyMatches > 0`, never whether `weekStart` is today's: that listed only the players who came today
- **Private data:** `users/{userId}/matches/{matchId}` — only the player and admins can read it. Visitors of a public profile get the matches from `/api/player-matches` (`netlify/functions/player-matches.mts`), which decides with `src/lib/public-matches.ts` what they may see: no private notes or GEM IDs, and an opponent's name only if that player shows it
- **Privacy settings:** `usernames`, `leaderboard` and `feedEvents` repeat names or settings of the profile. `updateProfile()` keeps them in line, and `netlify/functions/lib/profile-copies.ts` corrects leftovers twice a day (and removes visits by players who are no longer public). A new copy belongs in both
- **Lists and rules:** for a list, Firestore only knows the fields the query filters. A rule with `resource.data.get('field', default)` then sees the default and lets everything through; read the field directly (`resource.data.field == false`), so that a list without the filter is refused
- **Teams:** `teams/{teamId}` + `teams/{teamId}/members/{uid}` + `teamnames/{slug}`
- **Groups:** `groups/{groupId}` + `groups/{groupId}/members/{uid}` + `groupnames/{slug}` + `users/{uid}/groups/{groupId}` (membership tracking)
- **Invites:** `teamInvites/{id}`, `groupInvites/{id}`

### Import Pipeline

6 import methods all feed into `importMatchesFirestore()`. Duplicates are recognised in one place, `src/lib/match-dedup.ts`, which guests, the sandbox and the server sync use too: an import adds new matches and fills in what stored ones were missing, it never changes a stored value. The one exception is the date of an event that was still running: GEM doesn't show it yet, so it's a guess (`dateGuessed`) until an import brings the real one.
1. **Browser Extension** (`extension/`) — `gem-reader.js` reads the pages of the GEM history, `content.js` puts the buttons on GEM and opens /import with the matches in the address. `background.js` fetches pages for this site, see "Updates from GEM" below. `signed-in.js` shows the way back to players who went to GEM from here only to sign in
2. **Bookmarklet** (`public/bookmarklet.js`) — the same without an extension; its address is packed with gzip. Both are read by `readImportLink()`
3. **Copy-Paste** (`gem-paste-import.ts`) — heuristic parsing with 20+ regex patterns
4. **CSV** (`gem-import.ts`) — structured, most reliable
5. **Single Event** (`single-event-import.ts`) — quick manual entry
6. **Admin Auto-Sync** — serverless function with stored credentials

**Updates from GEM:** with version 2.6 of the extension, new matches come in by themselves for players who turned that on. `gem-extension.ts` asks the extension for pages (its version decides whether it's there), `gem-reader.ts` is the extension's own reader, `gem-news.ts` decides what is new, `gem-update.ts` saves it, and `gem-update-state.ts` keeps in the browser how it went. `GemUpdater` in the layout looks at most every half hour. When GEM has signed the player out, the home page asks them to sign in there (`GemSignIn`), the extension brings them back (`from=fabstats` in the address, which GEM keeps through its sign-in), and it finds out every minute whether they are signed in by now. Nobody looks these matches over before they are saved, so only what is clearly new comes in: events since the newest one from GEM that is here (from the second look on: those that the last one didn't find on GEM), and of an event that is partly here the rounds that were played since. Not if there are matches from the day before it began or later that GEM doesn't account for: they may be the same ones, logged by hand (a running event has no day on GEM, there it's the last 30 days). The other events wait for the player, who gets a link to the import page. An event that a look has seen, or the player on the import page, and that isn't here was left out or deleted, and stays away. All of that is decided right before saving, with the list on the server: the one in this tab can be an old one. A missing page, somebody else's GEM number, and a history without events or days stop it. An import never leaves an event half saved (`inBatches()` in `firestore-storage.ts`), or the next look would let it wait. What happens after any import (feed, leaderboard, records) is in `after-import.ts`. The extension's reader and this site have to fit together: a change of `gem-reader.js` works here at once, but on GEM's pages only with the next version in the stores. `npm run build:ext` packs two extensions, Firefox needs its own (`extension/firefox/`).

**Newcomers,** who have no match here yet, see `FirstImport` on the import page: the way that fits the device in front of them (`readDevice()` in `src/lib/device.ts`), and the other ways below it. Golden is only the next thing to press. If they add the extension meanwhile, the page that is open notices it (`onceThere()` in `gem-extension.ts`), and its button takes the place of the steps. Above all that they can type in their GEM ID and see how many matches their opponents have brought in already (`KnownAlready`, `/api/known-matches`). That looks through all players' matches and profiles, which needs the collection group indexes on `matches.opponentGemId` and `profile.gemId` in `firestore.indexes.json`. Anybody can type in anybody's GEM ID, so the answer stays totals that name nobody (`src/lib/known-matches.ts`), and a GEM ID that is saved in a hidden profile counts as unknown. A document `unlistedGemIds/<GEM ID>` leaves out somebody who asked for that.

**Players whose list is out of date** hear it on the home page (`MissingEvents`, `/api/missing-events`): how many events since their newest imported match only opponents' records have. `src/lib/missing-events.ts` decides what is missing: GEM's number of an event is the same for all players, so it counts more than day and name. The GEM ID in a profile can have a wrong digit, so nobody hears anything before one of their own matches is in an opponent's list as well. Who may hear about which records is decided for both in `netlify/functions/lib/opponents-records.ts`. Nobody who gets the updates from GEM is asked about, there it comes in by itself.

No import waits for a hero. `eventsWithoutHero()` (`src/lib/stats.ts`) finds the events that miss one, and `MissingHeroes` sets it for many at once, after the import and on the Events page.

### Event Type Classification

`getEventType()` in `src/lib/stats.ts` determines event types, with the name rules from `src/lib/event-classification.ts` (shared with the server functions). Pipeline:
1. `match.eventTypeOverride` — user manual override (final)
2. `refineEventType(eventType, eventName)` — checks name for keywords, validates against GEM type
3. `guessEventTypeFromNotes(notes)` — parses from match notes
4. A qualifier ("World Championship Qualifier", "WCQ", "Pro Tour Invitational") is never the major it leads to → a smaller type it names, or "Other"
5. GEM's own "Road to Nationals" beats a name that only says "Nationals"

### OG Image System

- Serverless function: `netlify/functions/og-image.mts`
- Edge functions: `netlify/edge-functions/og-rewrite*.ts` put the picture and the names into the heads of player, store, league, team, group and tier list pages
- On player pages and shared foils they also write into the page itself, so that a visitor sees who it is long before the code is loaded: the words of elements with `data-awaits` (`ProfileLoading.tsx`, `FriendFoil.tsx`), and data for the code (`playerInPage()`). Such an element needs `suppressHydrationWarning` and a text of its own, or React throws the words away. `usePageTitle()` keeps the title of the tab, which Next would set back to the one of the build
- Pages that are finished at build time (Meta, format and hero pages) name their picture themselves, with `sharePicture()` from `src/lib/share-picture.ts`
- Fonts: WOFF files in `netlify/functions/fonts/` (satori doesn't support WOFF2)
- Domain: All URLs must use `www.fabstats.net` (bare domain 301-redirects)
- `netlify.toml` must include `node_modules/@resvg/resvg-js-*/**` and fonts in `included_files`

### Wrapped (a year as a booster pack)

- `src/lib/wrapped.ts` counts a year, `src/lib/wrapped-cards.ts` makes the cards, and `src/components/wrapped/pack/` draws them with three.js, which loads only with a pack. In December and January (UTC) the pack opens by itself on the home page.
- **Results at events:** `src/lib/big-finishes.ts` says what a result is worth (`WORTH` of the event times `PART` for how far it went) and what to call it. The pack, the year page, the import page and the share cards all ask it.
- **How rare a card is:** `netlify/functions/wrapped-ranks.mts` compares all players, every ten minutes in season. Its notes are in `wrappedYears`, the result is in `community/_wrapped_<year>`, and each build copies that to `src/lib/generated/wrapped-ranks.json` for when it can't be read. After a change of what counts (`numbersOf()`, `computeWrappedStats()`), count up `RULES` in `netlify/functions/lib/wrapped-count.ts`, or most players keep their old numbers.
- **The link of a foil,** `/wrapped/<username>-<code>`: `wrapped-link.mts` keeps the foil and its picture in `wrappedLinks`, and `og-rewrite-wrapped.ts` puts them into the head of the page. A new field or a longer text on the foil has to get through `cleanFoil()` in `src/lib/wrapped-link.ts`, or no link is made. Count up `LOOK` in `netlify/functions/lib/wrapped-links.ts` when the pictures change. The foil and its words are in the page before its code: the address has to stay public in `LayoutShell`, and what waits for its words has `data-awaits`. Netlify's cache keeps a link's answers for a day under `cacheTag()`, so whatever removes links calls `removeLinks()`.
- **How often these links are opened:** `wrapped-visit.mts` counts it in `analytics/wrappedLinkVisits`, one number per day (Pacific time), and the admin page shows it. The player's own look at it, reloads, bots and previews of the site don't count. Tests against the live site have to block `/api/wrapped-visit`, or they count as visitors.
- Neither `wrappedYears` nor `wrappedLinks` has a rule in `firestore.rules`: only the server gets at them. Deleting an account deletes its links.
- The still pictures in `public/wrapped` show the year and the example's foil, so they need new ones every December and after a change of the foil.

## Frozen Daily-Game Pools — card package bumps

FaBdoku (hero + card modes), HeroGuesser, and BruteBrawl pick daily answers by indexing pools derived from the card list, so pool size/order are hidden inputs to every seed. Pools are frozen, **date-gated** snapshots in `src/lib/games/frozen-pool.ts`: the v3 era (package 3.6.232) serves dates before `POOL_V4_CUTOVER`, v4 (4.0.62) after it, and v5 (7.3.28) from `POOL_V5_CUTOVER`. Bumping `@flesh-and-blood/cards` without this dance silently rewrites historical puzzles:

1. Move `END` in `scripts/verify-frozen-pool.ts` to the day before the new cutover, then `npx tsx scripts/verify-frozen-pool.ts capture fixtures.json` — BEFORE the bump. A stale `END` leaves recent puzzles unchecked.
2. Bump, then generate a NEW era as changes on top of the last one (see `scripts/gen-frozen-pool-v5.ts`) and add it in `frozen-pool.ts` with a FUTURE UTC cutover date. Never edit an existing snapshot. Skipping this is safe for history, but the card puzzle marks newly released cards wrong until it's done. If the merge slips past the cutover, move the cutover.
3. `npx tsx scripts/verify-frozen-pool.ts compare fixtures.json` — every pre-cutover date must be byte-identical. If the package corrected a field a category reads (cost, keywords, …), pin the old value in `PRE_V5_CARD_FIELDS`.
4. Hero Guesser deals its answers (see below), so the new pool needs an `answersFrom(POOL_V…_CUTOVER)` in the `eras` of its `puzzle-generator.ts`. Without it the new heroes can be guessed, but are never the answer.

Also on every bump: review `LL_OVERRIDES`/`FORMAT_ADD_OVERRIDES` in `src/lib/heroes.ts` (a stale replace-override clobbers corrected upstream data), and NEVER re-run `scripts/generate-word-bank.js` (it reshuffles every historical crossword).

**Card manifests (do this FIRST after the bump, before the pool steps):** the client never imports `@flesh-and-blood/cards` directly — it is a single 8.8 MB bundle. `src/lib/heroes.ts` and `src/lib/cards.ts` read `src/lib/generated/{hero,card}-data.json`, produced by `npx tsx scripts/gen-card-manifests.ts` (`--check` exits 1 if the committed files drift from the installed package). Forgetting to regenerate means new sets/heroes silently never appear; the pool generator and verifier read through these manifests, so regenerate before capturing/comparing pools.

## Dealt Puzzles

Connections, Trivia, Timeline, Hero Guesser and the crossword deal their puzzles like a deck of cards since `DEALT_FROM` (`dealer()` in `src/lib/games/deal.ts`): nothing comes back before the others have had their turn. Before that every day drew from the whole bank, and the same Connections puzzle came up two days in a row.

New puzzles go to the END of their bank and into a new era with a first day in the future. Put into an existing era, or moved, removed or renumbered, they change days that people have played. `scripts/daily-deal.test.ts` notices, and also if something new has no era and so never comes up.

Matchup Mania deals pairs of heroes the same way. Their win rates come from a file (`src/lib/matchupmania/pairs-<month>.json`), not from the database, where they change with every import and two players got different rounds. Newer numbers: `npm run numbers && npx tsx scripts/gen-matchup-pairs.ts` writes a new file, which needs a line in `ERAS` (`src/lib/matchupmania/puzzle-generator.ts`) with a first day in the future. Once people have played with a file, it stays as it is.

## The Day of a Game

At midnight UTC, in the middle of the afternoon in America, the puzzles change, and nobody's puzzle may change under their hands. So a game never asks for today's date itself: `useGameDay()` (`src/components/games/GameDay.tsx`, around every game through `GameLayout`) says which day's puzzle the page shows, and the result is saved under that day. `useToday()` is for what is up right now, as on the games page.

So a result can come in late, after one of a newer day: `saveResult()` leaves it out of the game's numbers, or it would end the streak. And a tab from before an update can have saved another puzzle under today's date: a game that can't go on with such a state (Timeline, the crossword) begins anew.

A finished game shows its result inside `<GameOver>`, which leads on to the next one. What the games keep in the browser is read with `src/lib/games/saved.ts` and thrown away after a week. The days on which somebody played stay: `streak.ts` keeps them in the browser, and `activity.ts` brings them together with those on the server. A new game needs its own words for its result in `HOW` (`saved.ts`).

## Game Data Isolation

Each game has isolated: Firestore collections, localStorage prefixes, feed event types, activity actions, achievements, and profile badges. When adding a new game mode, create ALL layers.

**FaBdoku example (Hero vs Card mode):**

| | Hero Mode | Card Mode |
|---|---|---|
| Seed | `dateToSeed(date)` | `dateToSeed(date) + 1_000_003` |
| localStorage | `fabdoku-{date}` | `fabdoku-card-{date}` |
| Firestore | `fabdoku-results` | `fabdoku-card-results` |
| Feed event | `fabdoku` | `fabdoku-cards` |

## Key File Locations

| What | Where |
|------|-------|
| Types | `src/types/index.ts` |
| Stats computation | `src/lib/stats.ts` |
| Leaderboard | `src/lib/leaderboard.ts` |
| Teams CRUD | `src/lib/teams.ts` |
| Groups CRUD | `src/lib/groups.ts` |
| Achievements | `src/lib/achievements.ts` |
| Hero and format pages | `src/lib/community-numbers.ts`, `scripts/gen-community-numbers.ts` |
| Wrapped | `src/lib/wrapped.ts`, `src/lib/wrapped-cards.ts`, `src/components/wrapped/` |
| Profile badges | `src/lib/profile-badges.ts` |
| Feed events | `src/lib/feed.ts` |
| Activity logging | `src/lib/activity-log.ts` |
| Nav links (shared) | `src/components/layout/nav-data.tsx` |
| Firestore rules | `firestore.rules` |
| Netlify config | `netlify.toml` |

## Card Data Gotchas

- `@flesh-and-blood/cards` uses lowercase "Go again" (not "Go Again")
- Generic cards (601) excluded from class categories
- Pitch variants (Red/Yellow/Blue) are separate entries by `cardIdentifier`
- Card images: TCGplayer scans by product id (`src/lib/card-images.ts`). The old community CDN, `d2wlb52bya4y8z.cloudfront.net`, no longer exists. Any new image host must also be added to `img-src` in `netlify.toml`, or it works locally and is blocked in production.

## Git Workflow

- NEVER commit directly to main
- Create feature branches (`feature/description`) or fix branches (`fix/description`)
- Commit to the branch, push, and open a PR to merge into main
- Keep PRs focused — one feature or fix per branch
