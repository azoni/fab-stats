# FaB Stats — Architecture Diagrams

A one-page visual companion to [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). All diagrams render natively on
GitHub (Mermaid). For the narrative, tradeoffs, and feature inventory, read the full design doc.

---

## 1. System architecture

How the static front end, Firestore tiers, Netlify edge/functions, and the knowledge graph fit together.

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

---

## 2. The data-model spine: private matches → public projections

Raw matches stay private; every public surface is a derived, precomputed projection of them.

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

---

## 3. Static-export dynamic-route resolution

Why `/player/alex` works without a server: one static stub + Netlify rewrite + client-side slug read.

```mermaid
flowchart LR
    REQ["GET /player/alex"] --> RW{"Netlify [[redirects]]"}
    RW -->|"/player/* → /player/_.html (status 200)"| STUB["/player/_.html<br/>single static stub"]
    STUB --> HY["React hydrates"]
    HY --> PN["read slug via usePathname()<br/>(useParams returns the generated '_')"]
    PN --> DATA["fetch the profile of alex<br/>+ the matches a visitor may see"]
    DATA --> RENDER["compute stats (useMemo) → render"]
```

---

## 4. Import → stats → public projections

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

---

## 5. Store-page freshness (batch aggregation)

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

### Aggregator decision: full vs incremental

```mermaid
flowchart TB
    CRON["cron tick (every 30m)"] --> META{"last full sync &gt; 24h,<br/>store rules changed<br/>or no incremental marker?"}
    META -->|yes| FULL["FULL sync<br/>read all leaderboard docs<br/>rebuild every store + directory<br/>(catches removals & drift)"]
    META -->|no| INC["INCREMENTAL sync<br/>fetch docs changed since last run<br/>collect affected venueSlugs<br/>re-query only those stores"]
    FULL --> WRITE["write storeAggregates + _directory"]
    INC --> WRITE["write storeAggregates + _directory"]
```

---

## 6. Social share / OG image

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

---

## 7. Player profile page load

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

---

## 8. Backups

Firestore makes a weekly backup of the whole database by itself and keeps each one for four
weeks. For the past seven days it can also go back to any minute (point-in-time recovery).
There is no code for either in this repo; the settings belong to the database:

```bash
firebase firestore:backups:schedules:list    # the schedule
firebase firestore:backups:list              # the backups that exist
```

It bills storage only. (An export job used to do this from a Netlify function. It never had the
permission to export, and an export also bills a read for every document.)

A restore always goes into a **new** database, so nothing live is overwritten:

```bash
firebase firestore:databases:restore --backup <name from the list> --database restored
firebase firestore:databases:clone "(default)" restored --snapshot-time 2027-01-05T18:30:00Z
```

Copy what is missing from there. Matches a player deleted by mistake don't need a backup: they
stay in the recycle bin in Settings for 30 days.
