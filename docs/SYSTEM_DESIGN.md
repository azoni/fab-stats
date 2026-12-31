# FaB Stats — System Design

> A reference architecture document for **fabstats.net**, a competitive statistics tracker, social
> network, and daily-games platform for the *Flesh and Blood* TCG. Written as a system-design
> walkthrough: the big bet, the data model, every subsystem, the key request flows, the tradeoffs,
> and where it would break at scale.
>
> 📊 Prefer the pictures? See **[ARCHITECTURE.md](ARCHITECTURE.md)** for a diagram-only quick reference.

---

## 1. TL;DR

FaB Stats lets players import their official tournament history (from GEM, the FAB tournament
system), then computes rich stats, achievements, leaderboards, head-to-heads, a community meta, and
social features (teams, groups, leagues, feed, DMs) on top of it. It also runs a suite of daily
puzzle games and a Neo4j-backed knowledge graph for semantic player discovery.

**The defining constraint:** it is a **100% static front end** (Next.js `output: 'export'`) on a CDN,
with **no application server**. Everything "dynamic" is achieved three ways:

1. **Client-side Firebase** (Auth + Firestore) for all per-user reads/writes.
2. **Scheduled / on-demand serverless functions** (Netlify Functions, Node) for anything a client
   *can't* do — chiefly aggregating across other users' private data.
3. **Edge functions** (Netlify Edge, Deno) for request-time HTML rewriting (OG/SEO).

That single bet — "no server, push logic to the client and to serverless at the edges" — explains
almost every other design decision in the system.

---

## 2. Tech Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js 16** (App Router, `output: 'export'` static export), **React 19** |
| Language | **TypeScript 5** (strict) |
| Styling | **Tailwind CSS v4** (`@theme` CSS-variable tokens → runtime `data-theme` switching) |
| Auth | **Firebase Auth** (email/password, Google OAuth, guest mode) |
| Primary DB | **Firestore** (client SDK with `persistentLocalCache` + multi-tab manager) |
| Hosting / CDN | **Netlify** (static `out/`, redirects, cache + security headers) |
| Serverless | **Netlify Functions** (Node Lambda): scheduled roll-ups, public profiles' matches, account deletion, OG image, KG, JSON-LD, GEM sync, assistant |
| Edge | **Netlify Edge Functions** (Deno): OG meta-tag rewriting |
| OG images | **satori** (JSX→SVG) + **@resvg/resvg-js** (SVG→PNG), WOFF fonts |
| Knowledge graph | **Neo4j** (property graph + vector ANN) + **MiniLM** 384-dim embeddings |
| Card data | **`@flesh-and-blood/cards`** npm package |
| Charts / UI | Recharts, lucide-react, Framer Motion, Radix UI, Sonner (toasts) |
| Companion | **Discord bot** (discord.js 14, separate repo `fab-stats-bot`) |
| Browser extension | MV3 content script (`extension/`), built + zipped into the main deploy |

---

## 3. High-Level Architecture

```mermaid
flowchart TB
    GEM["GEM tournament site<br/>gem.fabtcg.com"]

    subgraph Browser["BROWSER — static HTML hydrated by React 19"]
        EXT["Extension / Bookmarklet"]
        APP["React app<br/>Firebase Auth (client)<br/>Firestore client SDK + offline cache<br/>ALL owner stats (pure fns)<br/>localStorage: guest, sandbox, theme"]
    end

    subgraph FS["FIRESTORE"]
        PUB["PUBLIC<br/>leaderboard/uid · storeAggregates/slug<br/>heroMatchups · h2h · feed<br/>teams · groups · leagues"]
        PRI["PRIVATE<br/>users/uid/matches/*<br/>conversations · notifications"]
        ADM["ADMIN<br/>admin/config · banner · themeConfig"]
    end

    subgraph Netlify["NETLIFY (CDN)"]
        STATIC["static out/<br/>one _.html per route family"]
        EDGE["EDGE — Deno<br/>og-rewrite + JSON-LD injection"]
        FUNC["FUNCTIONS — Node<br/>store-aggregator (cron 30m/24h)<br/>leaderboard-compactor · community-aggregator<br/>player-matches · og-image (satori+resvg)<br/>kg-* · jsonld · gem-sync · lab-data"]
    end

    NEO["Neo4j<br/>knowledge graph + vector ANN"]
    DIS["Discord bot<br/>separate repo"]

    GEM --> EXT --> APP
    APP -->|"reads/writes — rules-gated"| PUB
    APP -->|owner-only| PRI
    APP -->|page loads| STATIC
    EDGE -->|Firestore REST| PUB
    APP -.OG crawl.-> EDGE
    EDGE --> FUNC
    FUNC -->|admin SDK — rules-bypass| FS
    FUNC --> NEO
    DIS --> ADM
```

**Plain-text version of the same diagram:**

```
                         ┌────────────────────────────────────────────────────────┐
                         │                      BROWSER (client)                    │
                         │                                                          │
 GEM tournament site ───▶│  Extension / Bookmarklet ──▶ /import                     │
 (gem.fabtcg.com)        │  React 19 app (static HTML hydrated)                     │
                         │   • Firebase Auth (client)                               │
                         │   • Firestore client SDK (persistentLocalCache)          │
                         │   • ALL stats computed here (pure fns over MatchRecord[])│
                         │   • localStorage: guest store, sandbox, theme, caches    │
                         └───────┬───────────────────────────────┬──────────────────┘
                                 │ reads/writes (rules-gated)     │ static assets, OG crawls
                                 ▼                                ▼
        ┌────────────────────────────────────┐     ┌───────────────────────────────────────┐
        │             FIRESTORE              │     │            NETLIFY (CDN)              │
        │  PUBLIC:  leaderboard/{uid}        │     │  • static out/ (one _.html per route) │
        │           storeAggregates/{slug}   │     │  • [[redirects]] /player/* → _.html   │
        │           heroMatchups, h2h, feed  │     │  • cache + CSP/security headers       │
        │           teams, groups, leagues   │     │                                       │
        │  PRIVATE: users/{uid}/matches/*    │     │  ┌─────────── EDGE (Deno) ──────────┐ │
        │           users/{uid}/notifications│     │  │ og-rewrite{,-store,-entity,-meta}│ │
        │  ADMIN:   admin/config, banner...  │◀────┼──┤ inject OG/Twitter meta + JSON-LD │ │
        └───────────────┬────────────────────┘     │  └──────────────────────────────────┘ │
                        │ admin SDK (rules-bypass)  │  ┌──────── FUNCTIONS (Node) ────────┐ │
                        │                           │  │ store-aggregator (cron 30m/24h)  │ │
                        ▼                           │  │ og-image (satori+resvg)          │ │
        ┌────────────────────────────────────┐     │  │ jsonld, kg-search/graph/stats    │ │
        │   SERVERLESS AGGREGATION / KG      │────▶│  │ kg-sync (nightly), gem-sync      │ │
        │   reads ALL matches, writes        │     │  │ lab-data, firebase-admin         │ │
        │   precomputed public docs          │     │  └──────────────────────────────────┘ │
        └───────────────┬────────────────────┘     └───────────────────────────────────────┘
                        ▼
                 ┌────────────┐         ┌────────────────────┐
                 │   Neo4j    │         │  Discord bot (sep. │
                 │ (KG + ANN) │         │  repo, writes      │
                 └────────────┘         │  analytics to FS)  │
                                        └────────────────────┘
```

---

## 4. The Central Bet: static export + client Firebase + serverless edges

**Decision:** No application server. Next.js compiles to static HTML; the client talks directly to
Firebase; serverless/edge functions fill the gaps.

**Why it works here:**
- **Cost & ops:** a CDN serving static files + Firestore's pay-per-use model is near-zero fixed cost
  and scales automatically. No servers to patch, no autoscaling to tune.
- **Per-user data is naturally client-shaped:** a logged-in user reads their *own* matches and
  computes their *own* stats. Firestore security rules enforce ownership; no backend needed to
  mediate.
- **Latency:** static HTML is instant from the edge; data streams in after hydration.

**What it costs (and how each cost is paid back elsewhere):**

| Cost of "no server" | Mitigation |
|---|---|
| No SSR → dynamic routes can't be pre-rendered per entity | `generateStaticParams` emits one `_.html` stub per route; client reads the real slug from `usePathname()`; Netlify redirects `/player/*` → `/player/_.html` |
| No server → can't put per-entity data in HTML for crawlers | Hero and format pages are finished HTML, with numbers **counted before each build**. For the rest, **edge functions** rewrite OG/Twitter meta + JSON-LD at request time |
| Firebase API keys ship in client JS | Firestore **security rules** are the real boundary; the keys are public by design |
| Clients can't read *other* users' private matches | **Serverless aggregators** (admin SDK) precompute public rollups (leaderboard, stores, meta), and `player-matches` hands out a public profile's matches without the opponents' names |
| No backend to rate-limit / validate writes | Rules check fields, and who may change a shared number and by how much |

This is the thread that ties the whole system together: **anything a single client can compute about
itself is done client-side; anything that requires crossing the public/private boundary is precomputed
server-side and published as a public document.**

---

## 5. Data Model

Firestore documents fall into three visibility tiers, enforced by `firestore.rules`. A leaderboard
entry or feed event only belongs to the first one while its player is public:

### Public (world-readable)
- **`leaderboard/{uid}`** — the denormalized per-user stats doc: totals, win rate, hero breakdown
  (by format/event type), weekly/monthly windows, streaks, **`venueBreakdown`** (top 50
  venues) and **`venueSlugs`** (array index). This is the workhorse public doc — it powers rankings,
  OG images, store aggregation, and the KG, all without touching private data.
- **`storeAggregates/{slug}`** + `_directory` — precomputed store pages (written only by the
  aggregator via admin SDK).
- **`community/*`** — ready-made copies for the first page load: rankings, totals, meta, player
  directory. Those ending in `_auth` need a sign-in, because they include players who hide from guests.
- **`heroMatchups/{docId}`** — community hero-vs-hero tallies, **bucketed by month** to bound doc
  growth; split by format / event type / rated.
- **`feedEvents/{id}`** — public activity stream (imports, achievements, placements, game results).
- **`teams/`, `groups/`, `leagues/`** (+ `teamnames/`, `groupnames/`, `leaguenames/` slug indexes,
  + `members` subcollections).
- **`matchThreads/{fingerprint}`** — shared match comment threads keyed by a deterministic
  cross-player fingerprint.
- Per-game results + public stats (`fabdoku-results`, `crosswordPlayerStats`, …).

### Private (the player and admins)
- **`users/{uid}/matches/{matchId}`** — the raw match records, with opponents' names and notes. Visitors
  of a public profile get them through `player-matches`, which leaves out private notes and the names
  of opponents who don't show theirs.
- **`h2h/{pairId}`** — precomputed head-to-head between two FaB Stats users (`pairId` = sorted UIDs),
  readable by these two.
- **`users/{uid}/notifications`, `/groups`, per-game `-stats`** etc.
- **`conversations/{id}` + `/messages`** — gated by a `participants` array; deterministic `id` =
  sorted UIDs.

### Admin
- **`admin/config`** (the admin email list — the root of trust), `admin/banner`, `admin/themeConfig`,
  `admin/badges`, `admin/mutedWallUsers`, `admin/discord-bot/*`.

**Key insight:** the public/private split is the spine of the whole system. Raw matches are private;
every public surface (rank, store, meta, KG, OG image) is a **derived, precomputed projection**
of those matches that deliberately exposes only aggregate or opted-in (`isPublic`) data.

```mermaid
flowchart LR
    PRI["PRIVATE<br/>users/uid/matches/*<br/>(opponents, results, notes)"]
    PRI -->|"updateLeaderboardEntry (client, on every change)"| LB["leaderboard/uid<br/>denormalized public stats<br/>+ venueBreakdown + venueSlugs"]
    PRI -->|"updateCommunityHeroMatchups (client)"| HM["heroMatchups<br/>monthly community meta"]
    PRI -->|"computeH2HForUser (client)"| H2H["h2h/pairId<br/>(the two players only)"]
    PRI -->|"player-matches (on request, admin SDK)"| PM["a public profile's matches,<br/>opponents without names"]
    LB -->|"leaderboard-compactor + community-aggregator (cron)"| CO["community/*<br/>rankings, meta, player directory"]
    HM -->|"matchup-snapshot (daily)"| MS["ready-made matchup totals"]
    LB -->|"store-aggregator (cron, admin SDK)"| SA["storeAggregates/slug<br/>+ _directory"]
    LB -->|"kg-sync (nightly, admin SDK)"| KG["Neo4j graph<br/>Player/Hero/Team nodes"]
    LB -->|"Firestore REST (edge)"| OG["OG images + meta tags"]
    classDef priv fill:#3a1f1f,stroke:#a33,color:#fff
    classDef pub fill:#1f2f3a,stroke:#39c,color:#fff
    class PRI,H2H priv
    class LB,HM,PM,CO,MS,SA,KG,OG pub
```

`MatchRecord` core fields: `date`, `heroPlayed`, `opponentHero`, `opponentName`, `opponentGemId`,
`result`, `format`, `venue`, `eventType` / `eventTypeOverride`, `notes` (`"Event Name | Round 5"`),
`day2?`, `rated?`, `editedAt?`, `commentCount?`, `source` (extension/bookmarklet/paste/csv/manual).

---

## 6. Subsystems

### 6.1 Frontend & Routing
- **Static export with client data.** Every page pre-renders to HTML; data streams in via hooks
  (`useMatches`, `useLeaderboard`, `useFeed`, `useTeam`, …).
- **Dynamic-route trick:** `generateStaticParams()` returns a single `{ slug: '_' }`, emitting one
  `_.html` per route family. Netlify `[[redirects]]` (status 200, not 301) map `/player/*`,
  `/teams/*`, `/group/*`, `/leagues/*`, `/stores/*`, `/inbox/*` to their `_.html` stubs. The
  component then reads the **real** slug from `usePathname()` (because `useParams()` returns the
  generated `"_"`). This is the single most important — and most error-prone — frontend pattern.
  An address without a page or a redirect gets `404.html` with the status 404.
- **Numbers in the HTML:** AI assistants and part of the search engines don't run JavaScript, so
  for them the client data doesn't exist. `scripts/gen-community-numbers.ts` (`npm run numbers`)
  reads the public totals and writes `src/lib/generated/community-numbers.json`: hero totals only,
  no player. `/heroes`, `/heroes/{hero}`, `/meta/{format}`, the sitemap, `llms.txt` and the tables
  on `/meta` and `/matchups` are made from it. Netlify runs the script before every build, and
  `weekly-rebuild` starts one each Tuesday. If the script fails, the last numbers stay.
- **Pages behind `useSearchParams()`** show their first view as the Suspense fallback, and
  `PageWithText` puts a text next to a page that waits for the sign-in check. Both exist so that
  the HTML isn't empty.
- **State:** React + module-level caches. The player's own matches live in one shared list
  (`match-store.ts`), so an edit or an import on one page shows on all others at once; real-time
  `onSnapshot` listeners for messages/notifications.
- **Theming:** Tailwind v4 `@theme` compiles utilities to `var(--color-…)`, so switching
  `<html data-theme>` re-skins the app with no CSS rebuild. An inline `<head>` script applies the
  saved theme before paint to avoid a flash.

### 6.2 Auth & Storage
- **Firebase Auth** with three modes: email/password, Google OAuth, and **guest mode**
  (localStorage-only). On sign-in, guest matches auto-migrate to Firestore.
- **`isAdmin`** is a client check against `admin/config` (cached 10 min). Admin emails are treated as
  non-secret; the real enforcement is in rules + the admin SDK boundary.
- **Storage layers:** Firestore (with offline persistent cache) for users; `localStorage` for guests
  (`storage.ts`), the **admin sandbox** (`sandbox-store.ts`), theme, and various SWR caches.
- **One duplicate check** (`match-dedup.ts`) is shared by the Firestore import path, guests, the sandbox
  and the server sync. Same GEM event number, round and opponent (name or GEM ID) = same match, whatever
  the result says now; without a number it takes date, event, round, opponent and result. Rounds and event
  names are compared in one spelling (`match-notes.ts`, `event-name.ts`). A stored match is never
  changed by an import, only completed where a field was empty.

### 6.3 Import Pipeline
Five methods converge on `importMatchesFirestore()` (duplicate check → 500-doc batches):
1. **Browser extension** — DOM-scrapes GEM, auto-detects heroes, LZ-compresses, opens `/import#ext=`.
2. **Quick-Sync bookmarklet** — mobile one-tap, `#quickext=`, silent dedup, recap of only-new.
3. **Copy-paste** — 20+ regex heuristics (`gem-paste-import.ts`); fragile but works anywhere.
4. **CSV** — structured GEM export; most reliable.
5. **Admin auto-sync** — serverless `gem-sync` with stored encrypted credentials.

After the write, a chain of **non-blocking** side-effects fires: `createImportFeedEvent`,
`updateLeaderboardEntry`, `linkMatchesWithOpponents` (cross-player hero exchange), `computeH2HForUser`,
`updateCommunityHeroMatchups`, achievement detection. The **post-import recap** (`session-recap.ts` +
`PostEventRecap.tsx`) shows record, hero insights (mastery tier-ups, win-rate deltas), new opponents,
session matchups with community context, day-2 celebration, and a "fill missing heroes" nudge.
Special handling: **hero-required gate** (hard block for events ≥ 2026-02-24 missing a hero),
**day-2 detection** (>10 swiss rounds), **per-format/round segment editor**, and an **admin sandbox**
that routes the entire flow to isolated localStorage with all Firestore side-effects skipped.

### 6.4 Stats Computation
All of it is **pure functions over `MatchRecord[]`**, run client-side in `useMemo` — no server compute,
no cached aggregates for the *owner's* view. `stats.ts` derives overall/hero/opponent/event/venue
stats, playoff finishes, streaks, tournament analytics (start patterns, bounce-back, rolling 10-event
win rate, submarine runs), day-2 boundaries, and event-type classification
(`override → refineEventType → guessFromNotes`, lowest-prestige wins, a qualifier is never the major it leads to).
Achievements (300+) are pure checks; only earned IDs are persisted, and `detectNewAchievements`
diffs before/after. Mastery tiers and badge tiers are count-based.

### 6.5 Aggregation & Serverless (the public projections)
This is where the public/private boundary is crossed, server-side:
- **`updateLeaderboardEntry`** (client, after every import, edit and deletion) writes the per-user
  public stats doc incl. `venueBreakdown` + `venueSlugs`.
- **`leaderboard-compactor.mts`** (every 30 min) and **`community-aggregator.mts`** (twice a day)
  publish ready-made copies in `community/*`: rankings, totals, home page meta, player directory. The
  first one also counts everybody's last 7 and 30 days again each day (`recent-numbers.ts`), because
  an entry keeps those numbers as they were on its player's last visit. The
  second one also corrects copies of privacy settings that got out of step with the profile.
- **`store-aggregator.mts`** (cron **every 30 min**; **full** resync if >24h since last full, else
  **incremental**): reads leaderboard docs via admin SDK, rolls up per-venue player/hero/format stats
  into `storeAggregates/{slug}`. Incremental finds changed docs since the last run, collects affected
  `venueSlugs`, and re-queries only those stores (`array-contains`). Private players count toward
  totals but are **not named** (`isPublic` filter). Full sync corrects drift (e.g. a player who *left*
  a store — incremental can't see removals). See §9.2 for the full flow.
- **`hero-matchups.ts`** — incremental community meta, month-bucketed, mirror-deduped by
  `opponentGemId` + lexicographic UID order. `matchup-snapshot.mts` adds the closed months up once a day,
  so the matchup page reads a ready-made copy plus the current month instead of thousands of counters.
- **`h2h.ts`** — precomputed pairwise records for instant `/compare`.
- **Knowledge graph** — nightly `kg-sync` ingests public leaderboard + matchups + articles into
  **Neo4j** (Player/Hero/Team nodes, `MATCHUP_WITH` edges). `kg-search` embeds free-text queries with
  a ~90 MB MiniLM model and runs vector ANN (optionally graph-filtered). `jsonld` serves
  schema.org JSON-LD; `kg-graph`/`kg-stats`/`lab-data` feed the `/lab` console and answer admins only.

### 6.6 OG Images & SEO
The static-export consequence: there's no per-entity HTML, so social previews are built at the edge.
- **Edge functions** (`og-rewrite{,-store,-entity,-meta}.ts`, Deno) intercept the HTML for
  `/player/*`, `/stores/*`, `/leagues|teams|group/*`, `/meta`, fetch data via **Firestore REST**
  (public API key, rules-gated), and rewrite `og:*`/`twitter:*`/canonical + inject Person/Org JSON-LD.
- **`og-image.mts`** (Node Lambda) renders a 1200×630 PNG with **satori + resvg-js** from WOFF fonts,
  reachable via clean `/og/<kind>/<slug>.png` URLs (Netlify 200-rewrites to the function for CDN
  cache-keying). Cache: 1h CDN, 1d stale-while-revalidate.
- All URLs are forced to the `www.fabstats.net` canonical (bare domain 301s; crawlers won't follow a
  301 for an image).

### 6.7 Social & Community
Teams, groups (with user-scoped membership docs for fast enumeration), leagues (scoring rules +
on-demand standings), friendships and DMs (**deterministic sorted-UID IDs** to avoid duplicate docs),
a global activity **feed** (visibility-filtered, deduped by user+type+date), **match comment threads**
(fingerprint-keyed across both players), polls, **featured profiles** ("reason" pools shuffled per
load), unified **SmartSearch** (players + teams + stores), the **store directory** (3-tier
memory→localStorage(SWR)→cold-aggregation cache), and a **mute/block** layer that filters spam from
every public surface.

### 6.8 Daily Games
FaBdoku (hero + card modes), Crossword, and companions. Each game is **fully isolated**: own Firestore
collections, own `localStorage` prefix, own feed event type, own seed. Determinism comes from
**UTC-date seeds** (`getTodayDateStr()` → `dateToSeed` → mulberry32). FaBdoku hero mode is locked to a
legacy **Java-style hash** (changing it breaks every historical puzzle + uniqueness score); newer
games use Fibonacci hashing. Card mode = hero seed **+ 1,000,003**. Per-cell **uniqueness scoring**
aggregates community picks; streaks guard against double-counting via `lastPlayedDate`.

### 6.9 Admin, Ops & Infra
A tabbed admin dashboard (users, feedback triage, analytics, backfills, banners, seasons, themes,
badges, mute, **import sandbox**, Discord bot analytics, event-type overrides). **Backfill jobs**
(`admin.ts`) batch-recompute leaderboard/GEM-IDs/match-linking/H2H/hero-matchups in 25-user
chunks. Analytics are **counter docs with hourly/daily buckets** (to dodge Firestore's ~1 write/sec/doc
hot-spot limit). Deploy = `npm run numbers && npm run build` (community numbers, browser-extension zip
**+** Next static export) → Netlify `out/`. `netlify.toml` carries redirects, immutable-vs-revalidate cache headers, and a strict-ish CSP
(must allow `unsafe-inline` for Firebase auth).

---

## 7. Caching & Consistency Model

The system is **eventually consistent** by design, with caching at many layers:

| Layer | Mechanism | Staleness |
|---|---|---|
| CDN HTML | `max-age=0, must-revalidate` | always fresh |
| CDN static JS/CSS | hashed, `immutable, 1y` | never (content-addressed) |
| OG images | CDN `s-maxage=1h` + `swr=1d` | ≤ 1h |
| Firestore client | `persistentLocalCache` | until revalidation |
| Store directory | memory + localStorage SWR, 15-min TTL | ≤ 15 min |
| Leaderboard doc | recomputed when the player's matches change | seconds |
| Rankings, totals, player directory | cron 30 min / twice a day | ≤ 30 min / ≤ 12 h |
| Store aggregates | cron 30 min / full 24h | ≤ 30 min (≤ 24h for removals) |
| Hero and format pages, `llms.txt` | each build, at least weekly | ≤ 7 days, with their date |
| Community matchups | current month live, closed months published once a day | seconds (≤ 24h for older months) |
| H2H | recomputed when either player's matches change | seconds |
| Knowledge graph | nightly sync | ≤ 24h |
| Admin status | in-memory, 10-min TTL | ≤ 10 min |

The deliberate stance: **freshness is traded for simplicity and cost** everywhere it's user-acceptable.
A new player showing up on a store page ≤ 30 min later is fine; paying for immediate cross-user
consistency is not worth the complexity (see the store-aggregation discussion in §9.2).

---

## 8. Security & Privacy Model

- **Firestore rules are the boundary** for everything the browser reads and writes. Public docs are
  world- or auth-readable; match records belong to the player and admins; `admin/*` writes require the
  admin email list. For a list, a rule only knows the fields the query filters, so every list filters
  `isPublic` (and `hideFromGuests` for guests).
- **Server functions use the admin SDK, which skips the rules.** What they hand out is their own
  responsibility: `player-matches` checks the profile's visibility, admin tools check the admin list.
- **Public/private split** keeps match records private while still powering rich public
  features via aggregates.
- **`isPublic` / `hideFromGuests` / `hideFromFeed` / `hideFromSpotlight`** give users graduated
  visibility control; aggregators and the KG honor them. They are repeated in the leaderboard entry
  and the feed events, and a public player's name in the search index: `updateProfile` changes these
  copies together with the setting, and `community-aggregator` corrects what is left twice a day.
- **Shared numbers** move together with what they count, in one batch: `memberCount` with the member
  entry, a kudos counter with the kudos. The rules refuse one without the other.
- **Account deletion** runs on the server (`delete-account.mts`). A test compares the collections in
  `firestore.rules` with what the deletion covers, so a new collection can't be forgotten.
- **CSP / security headers** in `netlify.toml` (X-Frame-Options DENY, HSTS, Referrer-Policy, etc.);
  CSP must permit `unsafe-inline` script for the Firebase auth flow.

---

## 9. Key Request Flows

### 9.1 Import → stats → public projections

```mermaid
sequenceDiagram
    actor U as User
    participant I as /import (client)
    participant PRI as Firestore private
    participant PUB as Firestore public
    U->>I: pick method, paste/scrape
    I->>I: parse, review, dedup, hero-gate
    I->>PRI: importMatchesFirestore (500-doc batches)
    I->>I: compute SessionRecap then render PostEventRecap
    par non-blocking side-effects
        I->>PUB: updateLeaderboardEntry
    and
        I->>PUB: createImportFeedEvent
    and
        I->>PUB: linkMatchesWithOpponents, H2H, heroMatchups
    end
```

```
User → /import (pick method) → parse (extension/paste/CSV) → review UI
  → applyImportOverrides (hero/format/day2/turn-order)
  → hero-gate check → importMatchesFirestore (dedup, 500-batches)   [PRIVATE write]
  → compute SessionRecap (before/after) → PostEventRecap
  → fire-and-forget:  feedEvent | updateLeaderboardEntry            [PUBLIC write]
                      linkMatchesWithOpponents | computeH2H
                      updateCommunityHeroMatchups | achievements
```

### 9.2 Store page freshness (a worked example of the whole pattern)

```mermaid
sequenceDiagram
    actor U as User import
    participant LB as leaderboard/uid (public)
    participant AGG as store-aggregator (cron 30m)
    participant SA as storeAggregates/slug
    participant P as Store page
    U->>LB: updateLeaderboardEntry writes venueSlugs (seconds)
    Note over AGG: runs every 30 min — full resync if >24h
    AGG->>LB: fetch docs changed since last run
    AGG->>AGG: collect affected venueSlugs, re-query each store
    AGG->>SA: rewrite store aggregate + directory (<=30 min)
    P->>SA: read one doc, render
```

```
t0  import → updateLeaderboardEntry writes leaderboard/{uid}
            with venueBreakdown + venueSlugs (incl. the store)      [seconds]
t1  store-aggregator cron (≤30m): incremental sync
      → find leaderboard docs changed since last run
      → collect affected venueSlugs → re-query each store's players
      → rewrite storeAggregates/{slug} + _directory                [≤30 min]
t2  store page reads storeAggregates/{slug}                        [immediate]
```
Why batched, not immediate? (1) **Architectural necessity** — the client can't read other players'
private matches, so the page *must* read a precomputed public doc built by something with admin
access. (2) **Read amplification** — rebuilding a store re-reads every player at it; doing that
synchronously on every import (×N stores, ×many concurrent importers) is wasteful; the cron
**coalesces**. (3) **Self-healing** — the nightly full sync fixes drift incremental can't see (e.g.
a player who *left* a store).

### 9.3 Social share / OG image

```mermaid
sequenceDiagram
    participant C as Crawler
    participant E as Edge og-rewrite
    participant FS as Firestore REST
    participant OG as og-image fn (satori+resvg)
    C->>E: GET /player/alex
    E->>FS: fetch leaderboard for alex
    E-->>C: HTML with og:image + Person JSON-LD
    C->>OG: GET /og/player/alex.png (Netlify 200-rewrite)
    OG-->>C: 1200x630 PNG, cached 1h
```

```
Crawler GETs /player/alex
  → Edge og-rewrite intercepts HTML
  → Firestore REST fetch leaderboard{username:alex} (public)
  → inject og:title/description/image + Person JSON-LD
  → crawler reads og:image = www.fabstats.net/og/player/alex.png
  → Netlify 200-rewrite → og-image function → satori→SVG→resvg→PNG
  → cached at CDN (1h)
```

### 9.4 Player profile page load

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Netlify
    participant FS as Firestore
    B->>N: GET /player/alex
    N-->>B: /player/_.html (static stub)
    B->>B: hydrate, read slug from usePathname()
    B->>FS: getProfileByUsername
    alt your own profile, or an admin's visit
        B->>FS: load the matches
    else somebody else's public profile
        B->>N: POST /api/player-matches
        N->>FS: read them with the admin SDK
        N-->>B: the matches, opponents without names
    end
    B->>B: compute stats in useMemo, render
```

```
/player/alex → Netlify rewrite → /player/_.html (static)
  → React hydrates, reads slug from usePathname()
  → getProfileByUsername → own profile or admin: load the matches from Firestore
                          → otherwise: POST /api/player-matches (opponents without names)
  → compute*Stats (client, useMemo) → render
```

---

## 10. The Big Tradeoffs

| Decision | Why | What it costs |
|---|---|---|
| **Static export, no server** | Cheap, auto-scaling, zero ops | No SSR; `_.html` stub trick; OG at edge; keys client-side |
| **Client-side Firebase + rules** | No auth backend; per-user data is client-shaped | Keys public; no central rate limit; every shared counter needs its own rule |
| **Public/private doc split** | Protect raw matches; still enable public features | Must maintain *derived* public docs in sync with private source |
| **Precomputed aggregates (store/meta/H2H)** | Clients can't read others' private data; read scales with #stores not #matches | Backend complexity; staleness; consistency upkeep |
| **Batch cron aggregation (30m/24h)** | Coalesces redundant rebuilds; cheap | ≤30 min latency; removals only caught by full sync |
| **Stats computed client-side (pure fns)** | Real-time UI on edit; no compute layer; matches are small (<1k) | Slow on huge histories; can't query "top players" without iteration → hence leaderboard doc |
| **Leaderboard = single denormalized doc** | One read per player to rank | Must be rewritten after every change of the player's matches |
| **Edge OG rewrite** | Per-entity previews without per-entity HTML | Firestore call per crawl; the edge functions keep copies of a few helpers (drift risk) |
| **satori+resvg over headless Chrome** | <1 MB vs 500 MB; sub-second; cheap | Layout quirks; explicit sizes; WOFF-only fonts |
| **Guest mode (localStorage) + migrate** | Zero-friction trial | Data lost if storage cleared; no cross-device |
| **Per-game isolated collections** | Independent evolution; safe deletion | Schema duplication per game; no cross-game aggregation |
| **UTC-only game seeds** | Same puzzle worldwide; deterministic | Easy to break with local-time date calls → one shared helper (`games/date.ts`), tested in five time zones |
| **Frozen FaBdoku hash** | Preserves all historical puzzles | Two hash impls forever; legacy debt |
| **Deterministic IDs (friendships/convos/H2H/threads)** | Idempotent, dedup without a server | 3rd participant needs new scheme; UID exposure |
| **Analytics as bucketed counters** | Avoids Firestore hot-doc write limit | Can't slice by user/precise time |
| **Admin status cached 10 min** | Avoids per-request read | New admins wait ≤10 min |

---

## 11. Where It Breaks at Scale (and what I'd change)

The current design is excellent for its actual scale (thousands of users, <1k matches each). The
fault lines if it grew 100×:

1. **Client-side stats on huge histories.** A player with 10k+ matches recomputes everything in
   `useMemo` on the main thread. *Fix:* web worker, or precompute a per-user stats cache server-side.
2. **`importMatchesFirestore` reads *all* existing matches** to build the dedup set on every import.
   *Fix:* maintain a fingerprint index doc, or query by date range.
3. **Community counters are written by the browser**, within what the rules allow. *Fix:* count on the
   server, from the match records.
4. **Leaderboard re-sync is O(all users)** in 25-user batches with no checkpointing — hours at scale,
   restart-from-zero on crash. *Fix:* incremental/cursored backfill, or event-driven recompute.
5. **Store aggregation coalesced at 30 min** but full sync re-reads the entire leaderboard. *Fix:*
   for freshness, **trigger a scoped incremental sync on import** (debounced) — re-reads only that
   user's 1–3 stores; keep the cron as a safety net. (Deferred: ≤30 min is acceptable.)
6. **Helpers copied into the edge functions.** The Node functions import light modules from `src/lib`
   directly; the edge functions still carry their own versions. *Fix:* share them there too.
7. **KG nightly sync** → 24h lag for new players / privacy changes. *Fix:* incremental KG upserts on
   import for opted-in public players.
8. **OG cold-start** (satori + ~font load) can exceed crawler timeouts on first share. *Fix:* warm
   pool / pre-render on profile creation / smaller card.
9. **Single canonical-domain + `unsafe-inline` CSP** — acceptable, but tightening CSP needs a Firebase
   SDK that doesn't require inline scripts.

---

## 12. Complete Feature Inventory

**Match tracking & import**
- 5 import methods (extension, bookmarklet, copy-paste, CSV, admin auto-sync) with fingerprint dedup
- Guided review: per-event hero, per-round hero/format segment editor, turn-order, notes
- Day-2 detection + per-format record split; hero-required gate (post-2026-02-24)
- Opponent-hero pre-fill (read opponents' linked matches) + post-import cross-player linking
- Coverage-data enrichment (fabtcg.com top-8 decklists)
- Post-import recap (record, hero insights, mastery tier-ups, new opponents, community matchup context)
- Quick-Sync (mobile, silent dedup, per-event remove) + admin import **sandbox** (isolated, routable)

**Stats & profile**
- Overall / hero / opponent / matchup / event / venue stats; format splitting
- Playoff finish classification, trophy case, best finish
- Tournament analytics (start patterns, bounce-back, rolling win rate, submarine runs, after-bye, etc.)
- 300+ achievements, hero mastery tiers, profile/event/admin badges, kudos
- Profile customization (themes, backgrounds, card borders, underlines, emblems, showcase)
- Public/private visibility controls; "On This Day"; share cards

**Community & social**
- Public leaderboard with ranks/tiers; community **meta** + matchup matrix
- Teams, groups, leagues (scoring + standings), friends, DMs, notifications inbox
- Activity feed (imports, achievements, placements, game results) + reactions + comments
- Match comment threads (cross-player), polls/predictions, featured profiles, discover
- Global search (players/teams/stores), **store directory** + per-store pages, head-to-head `/compare`
- Mute/block moderation across all public surfaces

**Daily games**
- FaBdoku (hero + card), Crossword, and companion games; streaks, uniqueness scoring, shareable results

**Discovery / SEO / integrations**
- Per-entity OG images (player/store/league/team/group/meta) + edge meta rewriting
- JSON-LD structured data; sitemap/robots; www canonicalization
- Neo4j knowledge graph: semantic player search, similarity, graph viz, `/lab` console
- Discord companion bot (commands + analytics)

**Admin & ops**
- Dashboard (users, feedback triage, analytics, growth)
- Backfills (leaderboard, GEM IDs, match linking, H2H, hero matchups, date fixes)
- Event-type overrides, banners, seasons, theme config, badge/mute management, broadcast
- Import sandbox; KG / SEO-health / content-performance consoles

---

*Generated from a full-codebase architecture sweep. For the canonical details of any subsystem, the
authoritative source is the code itself — this document is the map, not the territory.*
