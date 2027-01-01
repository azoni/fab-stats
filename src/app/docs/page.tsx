import type { Metadata } from "next";
import Link from "next/link";
import { DocsSearch } from "./DocsSearch";
import { BookIcon } from "@/components/icons/NavIcons";
import { getAllAchievements } from "@/lib/achievements";
import { VISIBLE_GAMES } from "@/lib/games";

export const metadata: Metadata = {
  title: "Docs",
  description: "How FaB Stats works — importing, Home tabs, Best Finish, Hero Mastery, Achievements, and more.",
};

// Counted from the code, so this page can't fall behind it.
const ACHIEVEMENT_COUNT = getAllAchievements().length;

const TOC = [
  { id: "about", label: "About" },
  { id: "tech-stack", label: "Tech & Architecture" },
  { id: "getting-started", label: "Getting Started" },
  { id: "home-workspace", label: "Home Workspace" },
  { id: "chrome-extension", label: "Browser Extension" },
  { id: "win-rate", label: "Win Rate & Record" },
  { id: "streaks", label: "Streaks" },
  { id: "best-finish", label: "Best Finish" },
  { id: "event-detection", label: "Event Detection" },
  { id: "hero-mastery", label: "Hero Mastery" },
  { id: "achievements", label: "Achievements" },
  { id: "cosmetics", label: "Cosmetics & Shop" },
  { id: "hero-shield", label: "Hero Data Shield" },
  { id: "formats", label: "Supported Formats" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "weekly-monthly", label: "Weekly & Monthly" },
  { id: "versus", label: "Versus" },
  { id: "nemesis", label: "Nemesis & Rival" },
  { id: "activity-feed", label: "Activity Feed" },
  { id: "friends", label: "Friends" },
  { id: "kudos", label: "Kudos" },
  { id: "fabdoku", label: "Daily Games" },
  { id: "discord-bot", label: "Discord Bot" },
  { id: "showcase", label: "Showcase & Pinned" },
  { id: "on-this-day", label: "On This Day" },
  { id: "community-meta", label: "Community Meta" },
  { id: "tournaments", label: "Tournament Stats" },
  { id: "teams", label: "Teams & Groups" },
  { id: "leagues", label: "Leagues & Stores" },
  { id: "more-tools", label: "More Tools" },
  { id: "privacy", label: "Privacy" },
];

export default function DocsPage() {
  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-violet-500/10 flex items-center justify-center ring-1 ring-inset ring-violet-500/20">
            <BookIcon className="w-4 h-4 text-violet-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fab-text leading-tight">Documentation</h1>
            <p className="text-xs text-fab-muted leading-tight">Everything you need to know about FaB Stats</p>
          </div>
        </div>
        <DocsSearch toc={TOC} />
      </div>

      <div className="max-w-5xl mx-auto flex gap-10">
      {/* Sidebar TOC */}
      <nav className="hidden lg:block shrink-0 w-48 sticky top-20 self-start max-h-[calc(100vh-6rem)] overflow-y-auto">
        <p className="text-xs font-semibold text-fab-muted uppercase tracking-wider mb-3">On this page</p>
        <ul className="space-y-1">
          {TOC.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="block text-sm text-fab-muted hover:text-fab-text transition-colors py-0.5"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        <div className="space-y-14">
          {/* ─── About ─── */}
          <section id="about">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">About</h2>
            <p className="text-sm text-fab-muted mb-3">
              FaB Stats is a community-built match tracker and analytics platform for Flesh and Blood.
              It was created by <span className="font-medium text-fab-text">azoni</span> as a passion project
              to give FaB players a way to track their competitive journey, analyze their performance,
              and connect with the community.
            </p>
            <p className="text-sm text-fab-muted">
              The project is independent and community-driven — not affiliated with Legend Story Studios.
            </p>
          </section>

          {/* ─── Tech Stack ─── */}
          <details id="tech-stack" className="group">
            <summary className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border cursor-pointer list-none flex items-center gap-2">
              <svg className="w-4 h-4 text-fab-muted transition-transform group-open:rotate-90" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" /></svg>
              Tech &amp; Architecture
            </summary>
          <section>
            <h2 className="text-lg font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Tech Stack</h2>
            <p className="text-sm text-fab-muted mb-4">
              FaB Stats is built with modern web technologies, optimized for speed and static deployment.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ["Next.js", "React framework with static export for fast page loads"],
                ["React 19", "UI library powering all interactive components"],
                ["Firebase / Firestore", "Real-time database for player data, leaderboards, and feeds"],
                ["Tailwind CSS", "Utility-first styling for a consistent dark theme"],
                ["Netlify", "Hosting with edge functions for OG image generation and meta tags"],
                ["Chrome Extension", "Browser extension for one-click GEM data export"],
              ].map(([name, desc]) => (
                <div key={name} className="p-3 rounded-lg bg-fab-surface border border-fab-border">
                  <div className="text-sm font-medium text-fab-text">{name}</div>
                  <div className="text-xs text-fab-muted mt-1">{desc}</div>
                </div>
              ))}
            </div>
          </section>

          {/* ─── Architecture ─── */}
          <section id="architecture">
            <h2 className="text-lg font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Technical Architecture</h2>
            <p className="text-sm text-fab-muted mb-6">
              A deeper look at the engineering decisions, trade-offs, and patterns behind FaB Stats.
            </p>

            {/* Static export + client data */}
            <h3 className="text-sm font-semibold text-fab-text mb-2">Static Export with Client-Side Data</h3>
            <p className="text-sm text-fab-muted mb-3">
              FaB Stats uses Next.js with <code className="text-fab-text bg-fab-surface px-1 rounded">output: &apos;export&apos;</code> in
              production, generating a fully static site of pre-rendered HTML shells. All user data is fetched
              at runtime by the browser via the Firebase JS SDK — there is no server-side rendering of user content.
            </p>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Why static?</span> — Zero server cost, globally
                CDN-cached pages, instant TTFB, and no cold start latency. The entire site is served from
                Netlify&apos;s edge network.
              </p>
              <p>
                <span className="font-medium text-fab-text">Offline-capable caching</span> — Firestore is
                initialized with <code className="text-fab-text bg-fab-surface px-1 rounded">persistentLocalCache</code> using
                a multi-tab IndexedDB manager. Data survives page reloads, works across browser tabs without
                conflicts, and provides near-instant subsequent page loads from cache.
              </p>
              <p>
                <span className="font-medium text-fab-text">Dynamic routing trick</span> — Since static export
                can&apos;t produce truly dynamic routes, the build generates a single <code className="text-fab-text bg-fab-surface px-1 rounded">player/_.html</code> shell.
                Netlify&apos;s routing rules rewrite every <code className="text-fab-text bg-fab-surface px-1 rounded">/player/*</code> URL
                to this shell with a 200 status. The client reads the username from the URL path and fetches the
                player&apos;s data from Firestore at runtime.
              </p>
              <p>
                <span className="font-medium text-fab-text">Trade-off</span> — Crawlers only see an empty HTML shell,
                which is why the edge function system (below) exists to inject real meta tags at the CDN edge.
              </p>
            </div>

            {/* OG image pipeline */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">OG Image Generation Pipeline</h3>
            <p className="text-sm text-fab-muted mb-3">
              Social sharing (Twitter, Discord, Slack) requires per-player Open Graph images. FaB Stats generates
              these dynamically with a three-layer pipeline:
            </p>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Layer 1 — Clean URL proxy</span> — Netlify
                rewrites <code className="text-fab-text bg-fab-surface px-1 rounded">/og/player/username.png</code> to
                a serverless function, so crawlers and CDNs see a clean, cacheable image URL.
              </p>
              <p>
                <span className="font-medium text-fab-text">Layer 2 — PNG generation (Lambda)</span> — A Node.js
                serverless function uses satori (JSX → SVG) and resvg-js (SVG → PNG) to render a 1200&times;630
                player card. It queries Firestore via the REST API directly (avoiding bundling the full Firebase SDK)
                and bundles WOFF font files from disk. Images are cached at the CDN edge for 1 hour with 24-hour
                stale-while-revalidate.
              </p>
              <p>
                <span className="font-medium text-fab-text">Layer 3 — Edge meta tag injection (Deno)</span> — Netlify
                edge functions intercept HTML responses at the CDN edge. For player pages, the edge function fetches
                the static HTML shell, queries Firestore REST for the player&apos;s stats, and rewrites the
                {" "}<code className="text-fab-text bg-fab-surface px-1 rounded">&lt;title&gt;</code>,{" "}
                <code className="text-fab-text bg-fab-surface px-1 rounded">og:title</code>,{" "}
                <code className="text-fab-text bg-fab-surface px-1 rounded">og:image</code>, and description
                tags in-place before returning the response to the crawler.
              </p>
              <p>
                <span className="font-medium text-fab-text">Domain constraint</span> — All OG image URLs
                must use <code className="text-fab-text bg-fab-surface px-1 rounded">www.fabstats.net</code> because
                the bare domain 301-redirects to www, and Twitter&apos;s crawler does not follow redirects when
                fetching card images.
              </p>
            </div>

            {/* Firestore data model */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Firestore Data Model</h3>
            <p className="text-sm text-fab-muted mb-3">
              The database is structured around a few core collections with denormalized aggregates for read performance:
            </p>
            <div className="overflow-hidden rounded-lg border border-fab-border mb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-fab-surface">
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Collection</th>
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fab-border">
                  {[
                    ["users/{uid}/matches/*", "Per-user match subcollection — each doc is a match record"],
                    ["users/{uid}/profile/main", "Singleton profile document with display name, settings, visibility"],
                    ["usernames/{username}", "Username reservation — maps username to userId, and holds a public player's name for the search"],
                    ["leaderboard/{uid}", "Denormalized aggregate stats, rebuilt on every match save"],
                    ["feedEvents/{id}", "Global activity feed — imports, placements, achievements, FaBdoku"],
                    ["friendships/{id}", "Bidirectional friend pairs with participants array"],
                    ["kudos/{id}", "Individual kudos records between giver and recipient"],
                    ["kudosCounts/{uid}", "Aggregated kudos received per player"],
                  ].map(([col, desc]) => (
                    <tr key={col as string} className="text-fab-muted">
                      <td className="px-3 py-1.5 font-mono text-xs text-fab-dim whitespace-nowrap">{col}</td>
                      <td className="px-3 py-1.5 text-xs">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Atomic username reservation</span> — Profile creation
                uses a Firestore transaction to claim the username document and create the profile simultaneously,
                preventing race conditions where two users register the same username.
              </p>
              <p>
                <span className="font-medium text-fab-text">Prefix search</span> — Player search uses range queries
                on the usernames collection (e.g. &quot;biggs&quot; → range [&quot;biggs&quot;, &quot;biggt&quot;)).
                A parallel reversed-word query handles &quot;First Last&quot; vs &quot;Last First&quot; matching,
                with results deduped by Set.
              </p>
              <p>
                <span className="font-medium text-fab-text">Denormalized leaderboard</span> — Rather than querying
                every user&apos;s matches to build rankings, each user&apos;s aggregate stats (~30 fields including
                hero breakdowns, weekly/monthly windows, and playoff finishes) are precomputed and stored in a
                flat leaderboard collection. This trades storage for read speed — the leaderboard page fetches one
                collection instead of thousands.
              </p>
            </div>

            {/* Import pipeline */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Import Pipeline</h3>
            <p className="text-sm text-fab-muted mb-3">
              Getting match data from GEM into FaB Stats involves parsing noisy, semi-structured text:
            </p>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">GEM paste parser</span> — Parses raw copied text from
                the GEM website. The text contains navigation links, copyright notices, rating changes, and partial
                metadata intermixed with match rows. A regex noise filter discards ~20 categories of irrelevant lines
                before structured extraction begins.
              </p>
              <p>
                <span className="font-medium text-fab-text">Event boundary detection</span> — Date lines serve as
                event boundary markers. The parser collects context lines (format, venue, rated status, event type)
                between date markers to associate metadata with match groups.
              </p>
              <p>
                <span className="font-medium text-fab-text">Playoff detection</span> — Round names are pattern-matched
                (Top 8, Semifinals, Finals, Round P#, Quarter) to automatically detect playoff sections and infer
                Best Finish results.
              </p>
              <p>
                <span className="font-medium text-fab-text">Duplicate check</span> — Before writing,
                all existing matches are loaded and compared by event, round and opponent, using GEM&apos;s event
                number when both copies have one. Only new matches are added, in batches of 500. A match you already
                have keeps everything it has and only gets what was missing, like the store or your hero.
              </p>
              <p>
                <span className="font-medium text-fab-text">Extension vs paste</span> — The browser extension produces
                structured JSON with GEM event IDs for reliable grouping. The paste parser uses heuristic date/name
                matching. Both converge on the same internal format before write.
              </p>
            </div>

            {/* Leaderboard ranking */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Leaderboard &amp; Ranking System</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Ranking tabs</span> — Each tab is defined with a
                filter predicate and sort comparator. Rankings are computed client-side by filtering and sorting
                the full leaderboard snapshot. This avoids a separate Firestore query per tab.
              </p>
              <p>
                <span className="font-medium text-fab-text">Bulk-import pollution guard</span> — If more than 80%
                of a player&apos;s matches fall within the current weekly window and they have 30+ total matches,
                the weekly stats are zeroed out. This prevents bulk imports of old matches with incorrect dates
                from dominating the weekly leaderboard.
              </p>
              <p>
                <span className="font-medium text-fab-text">Client-side caching</span> — The leaderboard snapshot
                is cached in-memory for 30 minutes. Real-time subscriptions are not used here — the data is
                fetched once per session to minimize Firestore reads.
              </p>
              <p>
                <span className="font-medium text-fab-text">Ranked borders</span> — A player&apos;s &quot;best
                rank&quot; across all tabs determines their avatar glow tier (Grandmaster through Bronze for
                top 5). Event prestige tiers are separate — players with top-8 finishes at high-tier events
                receive card border colors reflecting their best event tier.
              </p>
            </div>

            {/* Share image system */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Share Image System</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">DOM-to-PNG capture</span> — Share cards are rendered as
                real React DOM elements off-screen, then captured as PNG blobs using html-to-image at 2&times; pixel
                density (1.5&times; on mobile to stay within share sheet limits).
              </p>
              <p>
                <span className="font-medium text-fab-text">Platform-adaptive sharing</span> — The share function
                implements a waterfall: mobile native share sheet (navigator.share with file) → desktop clipboard
                image (ClipboardItem) → text URL fallback. Each strategy returns a typed result so the UI can show
                accurate feedback.
              </p>
              <p>
                <span className="font-medium text-fab-text">CORS retry</span> — If a profile card embeds an external
                avatar image that triggers a CORS error during capture, the function automatically retries with
                a filter that strips all images from the capture tree.
              </p>
            </div>

            {/* Achievement system */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Achievement Detection</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Pure function evaluation</span> — Each achievement
                is a static definition with a <code className="text-fab-text bg-fab-surface px-1 rounded">check(ctx)</code> predicate
                and optional <code className="text-fab-text bg-fab-surface px-1 rounded">progress(ctx)</code> function.
                Evaluation is a single filter over the definitions array against a pre-computed stats context —
                no database queries during evaluation.
              </p>
              <p>
                <span className="font-medium text-fab-text">Tiered groups</span> — {ACHIEVEMENT_COUNT} achievements are organized
                into groups with up to 11 tiers. Only the highest earned tier in each group is typically displayed,
                keeping profiles clean while rewarding long-term progression.
              </p>
              <p>
                <span className="font-medium text-fab-text">New achievement detection</span> — When a player imports
                matches, achievements are evaluated twice (before and after) and the difference is used to trigger
                feed events and notifications for newly unlocked badges.
              </p>
            </div>

            {/* Chrome extension */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Browser Extension Architecture</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                <span className="font-medium text-fab-text">Manifest V3, two parts</span> — A content script puts the
                buttons on GEM&apos;s pages, and a way back here for those who went there only to sign in. A
                background worker fetches pages of your GEM profile for this site, with the sign-in your browser has
                there. It answers no other site, and there is no server in between.
              </p>
              <p>
                <span className="font-medium text-fab-text">One reader</span> — The extension and this site read
                GEM&apos;s pages with the same file: events with their date, format, venue and type, the matches in their
                tables, and heroes from decklists. Events that are still running come from the player page.
              </p>
              <p>
                <span className="font-medium text-fab-text">Pages</span> — GEM splits a history into pages. They are
                fetched three at a time and tried a second time if one fails. An update stops at the first page
                without news, so most of them ask GEM for no more than two pages.
              </p>
              <p>
                <span className="font-medium text-fab-text">Data transfer</span> — The buttons on GEM open the import
                page with the matches packed into the address. Very large histories become a JSON file to upload. When
                this site asks for the matches itself, the extension hands the pages over directly.
              </p>
            </div>

            {/* Optimistic UI */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Optimistic UI Updates</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                Interactive features like kudos, reactions, and friend requests use optimistic UI — the interface
                updates immediately on click while the Firestore write happens in the background. If the write
                fails, the UI state is already consistent because the next page load will fetch the true state.
                This makes interactions feel instant despite the round-trip to Firestore.
              </p>
            </div>

            {/* Self-healing data */}
            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Self-Healing Data</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                Several features use a self-healing pattern: when reading data, if the canonical source
                (a user&apos;s private subcollection) has data but the public denormalized copy is missing,
                the read function automatically backfills the public collection. This recovers from silent
                write failures (e.g. Firestore rule misconfigurations) without requiring manual migration scripts.
              </p>
            </div>
          </section>
          </details>

          {/* ─── Getting Started ─── */}
          <section id="getting-started">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Getting Started</h2>
            <p className="text-sm text-fab-muted mb-3">
              FaB Stats imports your match history from the official GEM (Game Event Manager) system.
              There are several ways to get your data in:
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold">Extension</span>
                <span>Install it for Chrome, Firefox, Edge, or another browser on a computer. One click reads your whole history, with the heroes GEM lists, and new matches can come in by themselves from then on.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold">Bookmarklet</span>
                <span>A <Link href="/bookmarklet" className="text-fab-gold hover:underline">bookmark that reads your whole GEM history</Link> with one tap, heroes included. No extension needed, and it works on phones.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold">Paste</span>
                <span>Copy your match history directly from the GEM History page and paste it into the import box. Works on any browser.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold">File</span>
                <span>Upload the JSON file the extension saves for a very large history, or a CSV file from FaB History Scraper or other compatible tools.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold">By hand</span>
                <span>Add single matches that aren&apos;t in GEM, such as testing games, with &quot;Add&quot; on the home page.</span>
              </div>
            </div>
          </section>

          {/* ─── Home Workspace ─── */}
          <section id="home-workspace">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Home Workspace</h2>
            <p className="text-sm text-fab-muted mb-3">
              The Home section is the main logged-in workspace. It keeps the high-level profile and stat summary
              on the Overview tab, then lets you switch into Matches, Events, Opponents, Trends, and Tournament
              Stats from the tab row at the top of the page.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ["Overview", "Profile card, personal stats, filters, recent events, opponents, leaderboard ranks, trophies, and armory garden."],
                ["Matches", "Search your matches, filter them by hero, opponent, event, venue, or date, and correct or delete single records."],
                ["Events", "Group matches by event, update event metadata in bulk, and audit tournament records."],
                ["Opponents", "Review player records, mark favorites, and find repeat matchups."],
                ["Trends", "Charts for rolling win rate, hero performance, event types, formats, streaks, and time-based patterns."],
                ["Tournament Stats", "Round-by-round tournament analytics, event finishes, top cuts, and competitive event performance."],
              ].map(([name, desc]) => (
                <div key={name} className="p-3 rounded-lg bg-fab-surface border border-fab-border">
                  <div className="text-sm font-medium text-fab-text">{name}</div>
                  <div className="text-xs text-fab-muted mt-1">{desc}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-fab-dim mt-3">
              The direct URLs still work for bookmarks and sharing, but the sidebar stays lighter by keeping these
              tools grouped under Home.
            </p>
          </section>

          {/* ─── Browser Extension ─── */}
          <section id="chrome-extension">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Browser Extension</h2>
            <p className="text-sm text-fab-muted mb-3">
              The FaB Stats extension reads your match history on GEM, with the hero you registered for each event
              where GEM lists it. It uses the sign-in your browser has there, and your password stays with GEM.
            </p>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p>1. Install from the{" "}
                <a href="https://chromewebstore.google.com/detail/fab-stats-gem-exporter/kcaaaibikofempdbphoeeljdbjakhmjh" target="_blank" rel="noopener noreferrer" className="text-fab-gold hover:underline">Chrome Web Store</a>
                {" "}(also for Edge, Brave, and Opera) or from{" "}
                <a href="https://addons.mozilla.org/firefox/addon/fab-stats-gem-exporter/" target="_blank" rel="noopener noreferrer" className="text-fab-gold hover:underline">Firefox Add-ons</a>
              </p>
              <p>2. Sign in at gem.fabtcg.com in the same browser</p>
              <p>3. Come back to FaB Stats. The <Link href="/import" className="text-fab-gold hover:underline">import page</Link> now gets your matches with one click, and matches you already have are skipped</p>
              <p>4. On the home page, turn on that new matches come in by themselves. From then on, FaB Stats looks at GEM when you open it, and shows you what came in. When GEM has signed you out, it says so: sign in there again, and what you missed comes in. Older events that are missing, and events on a day you logged by hand, wait until you look them over. You can turn it off in <Link href="/settings" className="text-fab-gold hover:underline">Settings</Link></p>
            </div>
            <p className="text-sm text-fab-muted mt-3">
              Steps 3 and 4 need version 2.6 or newer. The extension also puts two buttons on your GEM match history
              page: &quot;Export All&quot; reads your whole history, and &quot;Quick Sync&quot; your newest events, or
              everything since a date you pick. Both open FaB Stats with your matches.
            </p>
            <p className="text-xs text-fab-dim mt-2">
              Each import tracks which extension version was used and whether data came from the extension,
              copy-paste, or CSV upload.
            </p>
          </section>

          {/* ─── Win Rate & Record ─── */}
          <section id="win-rate">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Win Rate &amp; Record</h2>
            <p className="text-sm text-fab-muted mb-3">
              Win rate is calculated as <span className="font-medium text-fab-text">wins / (wins + losses + draws)</span>.
              Draws count as matches played, so they lower it slightly. Byes don&apos;t count as matches or
              as wins, so they don&apos;t change it.
            </p>
            <p className="text-xs text-fab-dim">
              Example: 80 wins, 15 losses, 5 byes = 80/95 = 84.2% win rate.
            </p>
          </section>

          {/* ─── Streaks ─── */}
          <section id="streaks">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Streaks</h2>
            <p className="text-sm text-fab-muted mb-3">
              Streaks track consecutive wins or losses. Only wins extend a win streak and only losses
              extend a loss streak.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Draws break streaks</span> — A draw resets both
                your win streak and loss streak to zero.
              </p>
              <p>
                <span className="font-medium text-fab-text">Byes are ignored</span> — Byes don&apos;t count
                as a win and don&apos;t break your streak. They&apos;re skipped entirely in streak calculations.
              </p>
            </div>
            <p className="text-xs text-fab-dim mt-2">
              Matches are put in the order you played them, by date, event and round. When you played two
              events on one day, the one you saved first counts as the first. Your current streak shows the
              most recent consecutive result.
            </p>
          </section>

          {/* ─── Best Finish ─── */}
          <section id="best-finish">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Best Finish</h2>
            <p className="text-sm text-fab-muted mb-3">
              Your Best Finish is your top playoff result across all your events. Playoff rounds are
              recognized by their label in GEM (Playoff, Round P1, Top 8, Semifinals, Finals and so on).
              The same finish shows on the event itself, on your trophies and in the activity feed.
            </p>
            <p className="text-sm text-fab-muted mb-3">
              Finishes are ranked in this order:
            </p>
            <div className="grid grid-cols-4 gap-2 mb-4">
              {(["Champion", "Finalist", "Top 4", "Top 8"] as const).map((f, i) => (
                <div key={f} className="text-center py-2 rounded bg-fab-surface border border-fab-border">
                  <div className="text-xs text-fab-dim mb-0.5">#{i + 1}</div>
                  <div className="text-sm font-semibold text-fab-text">{f}</div>
                </div>
              ))}
            </div>
            <p className="text-sm text-fab-muted mb-2">
              How finish type is determined:
            </p>
            <div className="space-y-1 text-sm text-fab-muted mb-4">
              <p><span className="font-medium text-fab-text">Champion</span> — You won every playoff round you played</p>
              <p><span className="font-medium text-fab-text">Finalist</span> — You lost in the third playoff round, the finals</p>
              <p><span className="font-medium text-fab-text">Top 4</span> — You lost in the second playoff round</p>
              <p><span className="font-medium text-fab-text">Top 8</span> — You lost in the first playoff round</p>
            </div>
            <p className="text-sm text-fab-muted mb-4">
              GEM doesn&apos;t say how many players made the cut, so losses are counted as if it were a top 8. In
              an event that cut to a top 4, losing your first playoff match shows as Top 8 as well. An
              undefeated Skirmish without playoffs counts as a win.
            </p>
            <p className="text-sm text-fab-muted mb-3">
              When you have multiple finishes of the same type, the more prestigious event wins.
              Event prestige tiers:
            </p>
            <div className="overflow-hidden rounded-lg border border-fab-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-fab-surface">
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Event Type</th>
                    <th className="text-right px-3 py-2 text-fab-muted font-medium">Prestige</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fab-border">
                  {[
                    ["Worlds", 12], ["Path to Pro Tour", 11], ["Pro Tour", 10], ["The Calling", 9],
                    ["Nationals", 8], ["Battle Hardened", 7], ["Battlegrounds", 6], ["Showdown", 5],
                    ["Road to Nationals", 4], ["ProQuest", 3], ["Championship", 3],
                    ["Super Armory", 2], ["Skirmish", 2], ["On Demand", 1],
                  ].map(([name, tier]) => (
                    <tr key={name as string} className="text-fab-muted">
                      <td className="px-3 py-1.5">{name}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-fab-dim">{tier}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-fab-dim mt-2">
              Playoffs at an Armory, a Pre-Release, an On Demand event or an unrecognized type count too, but
              rank below all of these.
            </p>
          </section>

          {/* ─── Event Detection ─── */}
          <section id="event-detection">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Event Detection</h2>
            <p className="text-sm text-fab-muted mb-3">
              Events are grouped from your match data by event name, date, and venue. Matches from the
              same event are combined into a single event entry on your Events page.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Multi-format events</span> — Major tournaments
                like Nationals, Pro Tour, and Worlds combine all formats (e.g. CC + Draft) into a single event,
                rather than splitting them.
              </p>
              <p>
                <span className="font-medium text-fab-text">Day 2</span> — In an event with more than 10
                Swiss rounds, Day 2 starts at round 9, unless you set another round or clear it on the event.
                Tournament Stats compares your record on both days.
              </p>
              <p>
                <span className="font-medium text-fab-text">Event type classification</span> — Event types
                are refined from the event name using pattern matching. Common abbreviations are recognized
                (BH for Battle Hardened, PQ for ProQuest, RTN for Road to Nationals). If the event name
                contains a known type, it overrides the default GEM classification. Side events at a
                Calling, Nationals, or another major stay On Demand, as GEM files them, so they don&apos;t
                mix with results from the main event. Road to Nationals never counts as Nationals, and a
                World Championship Qualifier never counts as Worlds.
              </p>
              <p>
                <span className="font-medium text-fab-text">Rated events</span> — GEM marked events as
                &quot;rated&quot; until it retired ELO in September 2026, then took the mark off past
                events too. For matches imported since then, or from a CSV file, ProQuest, Showdown, Road to Nationals,
                Battlegrounds, Battle Hardened, The Calling, Nationals, Pro Tour, and Worlds count as
                rated. Rated match stats are tracked separately and have their own leaderboard tab with a
                minimum of 5 rated matches to appear.
              </p>
            </div>
          </section>

          {/* ─── Hero Mastery ─── */}
          <section id="hero-mastery">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Hero Mastery</h2>
            <p className="text-sm text-fab-muted mb-3">
              Play matches with a hero to progress through 8 mastery tiers. Each tier unlocks at a
              specific match count threshold with that hero.
            </p>
            <div className="overflow-hidden rounded-lg border border-fab-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-fab-surface">
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Tier</th>
                    <th className="text-right px-3 py-2 text-fab-muted font-medium">Matches Required</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fab-border">
                  {[
                    ["Novice", 1, "text-zinc-400"],
                    ["Apprentice", 5, "text-[#4ade80]"],
                    ["Skilled", 15, "text-[#2dd4bf]"],
                    ["Expert", 30, "text-[#cd7f32]"],
                    ["Master", 50, "text-[#60a5fa]"],
                    ["Grandmaster", 75, "text-[#f87171]"],
                    ["Legend", 100, "text-[#a78bfa]"],
                    ["Mythic", 150, "text-[#fbbf24]"],
                  ].map(([name, matches, color]) => (
                    <tr key={name as string}>
                      <td className={`px-3 py-1.5 font-medium ${color}`}>{name}</td>
                      <td className="px-3 py-1.5 text-right text-fab-muted">{matches}+</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* ─── Achievements ─── */}
          <section id="achievements">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Achievements</h2>
            <p className="text-sm text-fab-muted mb-3">
              Earn badges by hitting milestones, building streaks, mastering heroes, and exploring the game.
              There are {ACHIEVEMENT_COUNT} achievements in these categories:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
              {[
                ["Milestone", "Match and win count targets"],
                ["Streak", "Consecutive win achievements"],
                ["Mastery", "Hero dedication and skill"],
                ["Exploration", "Try new heroes, formats, venues"],
                ["Social", "Kudos given and received"],
                ["Games", "Daily game wins and streaks"],
                ["Fun", "Unique and quirky accomplishments"],
              ].map(([name, desc]) => (
                <div key={name} className="p-2.5 rounded-lg bg-fab-surface border border-fab-border">
                  <div className="text-sm font-medium text-fab-text">{name}</div>
                  <div className="text-xs text-fab-dim mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
            <p className="text-sm text-fab-muted mb-2">
              Each achievement has a rarity level:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                ["Common", "text-[#cd7f32] bg-[#cd7f32]/10"],
                ["Uncommon", "text-[#60a5fa] bg-[#60a5fa]/10"],
                ["Rare", "text-[#f87171] bg-[#f87171]/10"],
                ["Epic", "text-[#a78bfa] bg-[#a78bfa]/10"],
                ["Legendary", "text-[#fbbf24] bg-[#fbbf24]/10"],
              ].map(([name, classes]) => (
                <span key={name} className={`px-2.5 py-1 rounded-full text-xs font-medium ${classes}`}>
                  {name}
                </span>
              ))}
            </div>
          </section>

          {/* ─── Cosmetics & Shop ─── */}
          <section id="cosmetics">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Cosmetics &amp; Shop</h2>
            <p className="text-sm text-fab-muted mb-3">
              Importing matches and earning achievements mints <span className="text-fab-gold">coins</span> — a
              cosmetic-only currency you spend in the Shop (&ldquo;The Reliquary&rdquo;) to decorate your profile.
              Everything is code-rendered heraldic art, so it stays crisp on every theme. Your balance is shown in
              the Shop header.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              {[
                ["Avatar frames", "Engraved rings around your photo"],
                ["Companions", "Heraldic charges beside your avatar"],
                ["Auras", "A subtle backdrop glow"],
                ["Nameplates", "A chiselled banner behind your name"],
              ].map(([name, desc]) => (
                <div key={name} className="p-2.5 rounded-lg bg-fab-surface border border-fab-border">
                  <div className="text-sm font-medium text-fab-text">{name}</div>
                  <div className="text-xs text-fab-dim mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
            <ul className="text-sm text-fab-muted space-y-1.5 list-disc list-inside mb-3">
              <li><span className="text-fab-text">Buy directly</span> with coins, or try the <span className="text-fab-text">Reliquary pulls</span> (gacha) — published odds, a pity guarantee for rare-or-better, and coin refunds on duplicates.</li>
              <li><span className="text-fab-text">Equip</span> from the Shop or your profile&rsquo;s Customize drawer; equipped cosmetics render on your public profile and shareable avatar card.</li>
              <li>Coins are earned automatically and can&rsquo;t be bought with money — they&rsquo;re purely for fun.</li>
            </ul>
            <p className="text-xs text-fab-dim">
              Coins are server-authoritative: they&rsquo;re minted and spent on the server, so your balance and
              collection can&rsquo;t be tampered with from the browser.
            </p>
          </section>

          {/* ─── Hero Data Shield ─── */}
          <section id="hero-shield">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Hero Data Shield</h2>
            <p className="text-sm text-fab-muted mb-3">
              The shield badge next to your name shows how complete your hero data is across all matches.
              When you import matches, each match can have a hero attached. The more matches with hero data,
              the higher your shield tier. The badge appears everywhere your name shows: profile, leaderboard,
              activity feed, and share cards.
            </p>
            <p className="text-sm text-fab-muted mb-3">
              GEM doesn&apos;t always know which hero you played. Add the missing ones right after an import, or
              later with &quot;Set heroes&quot; on the Events page: pick a hero and tick every event where you played it.
            </p>
            <div className="space-y-2 mb-4">
              {[
                ["100%", "#fbbf24", "Gold", "Worlds-tier — every match has hero data"],
                ["90%+", "#a78bfa", "Purple", "Pro Tour-tier"],
                ["75%+", "#f87171", "Red", "Nationals-tier"],
                ["50%+", "#60a5fa", "Blue", "Calling-tier"],
                ["35%+", "#cd7f32", "Bronze", "Battle Hardened-tier"],
              ].map(([pct, color, label, desc]) => (
                <div key={label} className="flex items-center gap-3 p-2.5 rounded-lg bg-fab-surface border border-fab-border">
                  <svg className="w-5 h-5 shrink-0" style={{ color }} viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1.5 13.5l-3.5-3.5 1.41-1.41L10.5 11.67l5.09-5.09L17 8l-6.5 6.5z" />
                  </svg>
                  <div>
                    <div className="text-sm font-medium text-fab-text">{label} <span className="text-fab-dim font-normal">({pct})</span></div>
                    <div className="text-xs text-fab-dim">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-sm text-fab-muted">
              Below 35% completion no badge is shown. Import more matches with heroes or edit existing matches
              to increase your completion percentage.
            </p>
          </section>

          {/* ─── Supported Formats ─── */}
          <section id="formats">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Supported Formats</h2>
            <p className="text-sm text-fab-muted mb-3">
              Formats are detected automatically from your GEM event data. FaB Stats tracks:
            </p>
            <div className="flex flex-wrap gap-2">
              {["Blitz", "Classic Constructed", "Silver Age", "Golden Age", "Living Legend", "Draft", "Sealed", "Clash", "Ultimate Pit Fight", "Other"].map((f) => (
                <span key={f} className="px-2.5 py-1 rounded-full text-xs font-medium bg-fab-surface border border-fab-border text-fab-text">
                  {f}
                </span>
              ))}
            </div>
          </section>

          {/* ─── Leaderboard ─── */}
          <section id="leaderboard">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Leaderboard</h2>
            <p className="text-sm text-fab-muted mb-3">
              The leaderboard ranks all public players across multiple categories. Players need a minimum
              number of matches to appear on most tabs.
            </p>
            <div className="space-y-1 text-sm text-fab-muted">
              {[
                ["ELO Rating", "Our own rating from your match results, not GEM's (min 10 matches)"],
                ["Win Rate", "Highest win percentage (min 100 matches)"],
                ["Most Matches", "Total matches played"],
                ["Most Wins", "Total wins"],
                ["Win Streak", "Longest consecutive wins"],
                ["Weekly", "Matches and wins in the last 7 days"],
                ["Monthly", "Matches, wins, and win rate in the last 30 days"],
                ["Rated", "Rated match win rate and streaks (min 5 rated)"],
                ["Events", "Tournament events played"],
                ["Draws", "Most drawn matches"],
                ["Byes", "Most byes received"],
                ["Opponents", "Most different opponents faced"],
                ["Armory", "Armory-specific stats and win rates"],
                ["Earnings", "Lifetime prize money earned"],
                ["Top 8s", "Playoff finishes by event type"],
                ["Kudos", "Kudos received and given"],
                ["Daily Games", "Games played, win rates, and best scores"],
              ].map(([name, desc]) => (
                <div key={name} className="flex items-start gap-2 py-1">
                  <span className="shrink-0 font-medium text-fab-text w-28">{name}</span>
                  <span>{desc}</span>
                </div>
              ))}
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Ranked Borders</h3>
            <p className="text-sm text-fab-muted mb-2">
              The top 5 players on each tab receive a ranked border on their card:
            </p>
            <div className="space-y-1 text-sm text-fab-muted">
              {[
                ["1st", "Grandmaster", "Prismatic animated gradient"],
                ["2nd", "Diamond", "Cyan glow"],
                ["3rd", "Gold", "Gold border"],
                ["4th", "Silver", "Silver border"],
                ["5th", "Bronze", "Bronze border"],
              ].map(([rank, name, desc]) => (
                <div key={rank} className="flex items-center gap-2 py-0.5">
                  <span className="shrink-0 font-mono text-fab-dim w-8 text-right">{rank}</span>
                  <span className="shrink-0 font-medium text-fab-text w-28">{name}</span>
                  <span className="text-fab-dim">{desc}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-fab-dim mt-2">
              If you rank top 5 on multiple tabs, your profile shows the border from your highest rank.
            </p>

            <h3 className="text-sm font-semibold text-fab-text mt-6 mb-2">Where Borders Appear</h3>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Leaderboard cards</span> — Each leaderboard
                entry shows the ranked border for that tab&apos;s top 5.
              </p>
              <p>
                <span className="font-medium text-fab-text">Homepage profile card</span> — Your profile
                card on the homepage displays the border from your highest overall rank, along with your
                match count, win rate, events, and top hero.
              </p>
              <p>
                <span className="font-medium text-fab-text">Shareable profile card</span> — When you
                capture your profile as an image, the card includes your ranked border, tier ring around
                your avatar, trophy case, and armory garden.
              </p>
              <p>
                <span className="font-medium text-fab-text">Home and player cards</span> — Ranked borders
                carry through the Home overview, player profiles, and share cards so top leaderboard
                placements stay visible without needing a separate spotlight module.
              </p>
            </div>
          </section>

          {/* ─── Weekly & Monthly ─── */}
          <section id="weekly-monthly">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Weekly &amp; Monthly Stats</h2>
            <p className="text-sm text-fab-muted mb-3">
              Weekly and monthly leaderboard tabs track recent activity:
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Weekly</span> — Rolling 7-day window.
                Shows matches played and wins from the last 7 days.
              </p>
              <p>
                <span className="font-medium text-fab-text">Monthly</span> — Rolling 30-day window.
                Shows matches, wins, and win rate from the last 30 days.
              </p>
            </div>
            <p className="text-xs text-fab-dim mt-2">
              Bulk imports with incorrect dates are automatically detected and excluded from weekly/monthly
              stats to prevent inflated numbers. If the majority of a player&apos;s matches appear to land
              in the current period, the stats are reset to zero.
            </p>
          </section>

          {/* ─── Versus ─── */}
          <section id="versus">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Versus</h2>
            <p className="text-sm text-fab-muted mb-3">
              Compare your stats head-to-head against any other player. The Versus page locks you in as
              Player 1 and lets you pick an opponent — or choose from common opponents you&apos;ve both faced.
            </p>

            <h3 className="text-sm font-semibold text-fab-text mt-5 mb-2">Power Level</h3>
            <p className="text-sm text-fab-muted mb-3">
              Each player gets a composite score from 0&ndash;99 based on their overall stats. The formula
              combines seven weighted components, each measuring a different aspect of competitive strength:
            </p>
            <div className="overflow-hidden rounded-lg border border-fab-border mb-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-fab-surface">
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Component</th>
                    <th className="text-right px-3 py-2 text-fab-muted font-medium">Max Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fab-border">
                  {[
                    ["Win Rate", "30", "Scales with match count — full weight at 20+ matches"],
                    ["Match Volume", "15", "Log scale, caps at 500 matches"],
                    ["Event Success", "20", "Event wins (10), top 8 finishes (6), events played (4)"],
                    ["Streaks", "10", "Longest win streak (7), current win streak (3)"],
                    ["Hero Mastery", "10", "Unique heroes played (5), top hero depth (5)"],
                    ["Rated Performance", "10", "Rated win rate — requires 5+ rated matches"],
                    ["Earnings", "5", "Log scale — rewards any prize money earned"],
                  ].map(([name, pts, desc]) => (
                    <tr key={name as string}>
                      <td className="px-3 py-1.5">
                        <span className="font-medium text-fab-text">{name}</span>
                        <span className="block text-[11px] text-fab-dim mt-0.5">{desc}</span>
                      </td>
                      <td className="px-3 py-1.5 text-right text-fab-muted font-mono align-top">{pts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-fab-dim mb-4">
              Total possible: 100 points, displayed as 0&ndash;99. A new player with few matches will have a
              low volume and streak score, while a veteran with many events and hero variety scores higher
              across the board.
            </p>

            <div className="overflow-hidden rounded-lg border border-fab-border mb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-fab-surface">
                    <th className="text-left px-3 py-2 text-fab-muted font-medium">Tier</th>
                    <th className="text-right px-3 py-2 text-fab-muted font-medium">Power Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fab-border">
                  {[
                    ["Grandmaster", "80–99", "text-fuchsia-400"],
                    ["Diamond", "65–79", "text-sky-400"],
                    ["Gold", "50–64", "text-yellow-400"],
                    ["Silver", "35–49", "text-zinc-400"],
                    ["Bronze", "0–34", "text-amber-600"],
                  ].map(([name, range, color]) => (
                    <tr key={name as string}>
                      <td className={`px-3 py-1.5 font-medium ${color}`}>{name}</td>
                      <td className="px-3 py-1.5 text-right text-fab-muted">{range}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-5 mb-2">Dominance Score</h3>
            <p className="text-sm text-fab-muted mb-2">
              The dominance score determines the overall winner. Each stat category has a weight, and for
              every weighted stat, both players&apos; raw values are compared proportionally:
            </p>
            <div className="p-3 rounded-lg bg-fab-surface border border-fab-border mb-3">
              <p className="text-sm text-fab-text font-mono text-center">
                points = (your value / combined total) &times; 10 &times; weight
              </p>
            </div>
            <div className="space-y-1 text-sm text-fab-muted mb-3">
              {[
                ["Win Rate", "3"],
                ["Event Wins", "3"],
                ["Top 8 Finishes", "2.5"],
                ["Longest Win Streak", "2"],
                ["Earnings", "2"],
                ["Rated Win Rate", "2"],
                ["Current Streak", "1.5"],
                ["Monthly Win Rate", "1.5"],
                ["Armory Win Rate", "1.5"],
                ["Total Matches", "1"],
                ["Events Played", "1"],
                ["Unique Heroes", "1"],
                ["H2H Record", "4"],
              ].map(([name, weight]) => (
                <div key={name} className="flex items-center gap-2 py-0.5">
                  <span className="font-medium text-fab-text w-40">{name}</span>
                  <span className="text-fab-dim font-mono">&times;{weight}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-fab-dim mb-4">
              The head-to-head record carries the most weight (&times;4) when available, reflecting the
              importance of the direct matchup. Categories with missing data (e.g. no rated matches) are
              excluded rather than penalized.
            </p>

            <h3 className="text-sm font-semibold text-fab-text mt-5 mb-2">Common Opponents</h3>
            <div className="space-y-2 text-sm text-fab-muted mb-4">
              <p>
                Shows every opponent both players have faced, sorted by total combined games. For each shared
                opponent, win/loss records are compared side-by-side.
              </p>
              <p>
                <span className="font-medium text-fab-text">Edge detection</span> — An &quot;edge&quot; is when one
                player has a winning record (&ge;50%) against an opponent while the other has a losing record
                (&lt;50%). The Opponent Network summary counts how many edges each player has, giving a
                transitive comparison even when no direct head-to-head exists.
              </p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-5 mb-2">Verdict</h3>
            <p className="text-sm text-fab-muted mb-2">
              The verdict uses personality-driven language based on how wide the dominance gap is:
            </p>
            <div className="space-y-1 text-sm text-fab-muted mb-3">
              {[
                [">20% margin", "\"OBLITERATES\" — playing in a different league"],
                [">12% margin", "\"FLEXES\" — convincing dominance"],
                [">5% margin", "\"Edges it out\" — slim advantage"],
                ["<5% margin", "\"TOO CLOSE TO CALL!\" — rivalry is heating up"],
                ["<1% margin", "\"MIRROR MATCH!\" — carbon copies"],
              ].map(([threshold, desc]) => (
                <div key={threshold} className="flex items-start gap-2 py-0.5">
                  <span className="shrink-0 font-mono text-fab-dim w-24 text-right">{threshold}</span>
                  <span>{desc}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-sm text-fab-muted mt-4">
              <p>
                <span className="font-medium text-fab-text">H2H record</span> — If both players have faced each
                other, their direct head-to-head record is shown in a dedicated arena section with a visual
                win-rate bar.
              </p>
              <p>
                <span className="font-medium text-fab-text">Hero roster</span> — Side-by-side comparison of each
                player&apos;s top 5 heroes with match counts and win rates.
              </p>
              <p>
                <span className="font-medium text-fab-text">Share card</span> — Generate a shareable image of
                the showdown with power level tier icons, key stats, opponent network edges, and the verdict.
              </p>
            </div>
          </section>

          {/* ─── Nemesis & Rival ─── */}
          <section id="nemesis">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Nemesis &amp; Rival</h2>
            <p className="text-sm text-fab-muted mb-3">
              Home and the Opponents page highlight two special opponents, from 3 matches on:
            </p>
            <div className="space-y-3 text-sm text-fab-muted">
              <div className="p-3 rounded-lg bg-fab-surface border border-fab-border">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-fab-loss font-semibold">Nemesis</span>
                </div>
                <p>
                  The opponent you struggle against the most: the one you have your
                  <span className="font-medium text-fab-text"> lowest win rate</span> against,
                  if you have lost to them more often than you won. &quot;Unknown&quot; opponents are excluded.
                </p>
              </div>
              <div className="p-3 rounded-lg bg-fab-surface border border-fab-border">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-fab-text font-semibold">Rival</span>
                </div>
                <p>
                  The opponent you&apos;ve <span className="font-medium text-fab-text">played the most</span>,
                  whoever wins.
                </p>
              </div>
            </div>
          </section>

          {/* ─── Activity Feed ─── */}
          <section id="activity-feed">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Activity Feed</h2>
            <p className="text-sm text-fab-muted mb-3">
              The Activity page shows what the community is up to — match imports, tournament placements,
              and daily game results.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Type filters</span> — Filter by All, Imports,
                Placements, or Games. Your filter preference is saved between visits.
              </p>
              <p>
                <span className="font-medium text-fab-text">Community vs Friends</span> — Toggle between
                seeing all public activity or just activity from your friends and favorited players.
              </p>
              <p>
                <span className="font-medium text-fab-text">Discovery</span> — The global search bar is the
                fastest way to jump to players and teams, while Home keeps the personal activity and match
                management tools close to your own stats.
              </p>
            </div>
          </section>

          {/* ─── Friends ─── */}
          <section id="friends">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Friends</h2>
            <p className="text-sm text-fab-muted mb-3">
              Add other players as friends to see their activity in your feed and quickly access their profiles.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Friend requests</span> — Send a request from any
                player&apos;s profile. They&apos;ll see it in their notifications and can accept or decline.
              </p>
              <p>
                <span className="font-medium text-fab-text">Favorites</span> — Star any player from the
                Opponents page to add them as a favorite. Favorites appear in the Friends activity filter
                alongside accepted friends.
              </p>
              <p>
                <span className="font-medium text-fab-text">Friends-only profiles</span> — Players can set their
                profile visibility to &quot;Friends&quot; in Settings so only accepted friends can view their stats.
                Non-friends will see a locked profile message.
              </p>
            </div>
          </section>

          {/* ─── Kudos ─── */}
          <section id="kudos">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Kudos</h2>
            <p className="text-sm text-fab-muted mb-3">
              Give kudos to other players to recognize their gameplay and sportsmanship.
              Kudos appear on player profiles and are tracked on the Leaderboard.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Types</span> — There are four kudos types:
                Props (general), Good Sport (sportsmanship), Skilled (gameplay), and Helpful (community).
                Each appears as a button on player profiles.
              </p>
              <p>
                <span className="font-medium text-fab-text">Limits</span> — You can give up to 10 kudos per day
                across all types. Each player can receive at most one of each type from you. After revoking a
                non-Props kudos, there&apos;s a 7-day cooldown before you can re-give the same type to that player.
              </p>
              <p>
                <span className="font-medium text-fab-text">Admin endorsement</span> — When the site admin gives
                kudos to a player, those boxes display a subtle glowing border to highlight the endorsement.
              </p>
              <p>
                <span className="font-medium text-fab-text">Leaderboard</span> — Kudos received and given are
                tracked on the Rankings page with separate leaderboards for each type and a total category.
              </p>
            </div>
          </section>

          {/* ─── Daily Games ─── */}
          <section id="fabdoku">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Daily Games</h2>
            <p className="text-sm text-fab-muted mb-3">
              New puzzles every day at midnight UTC, the same ones for everybody:
            </p>
            <div className="space-y-1 text-sm text-fab-muted mb-4">
              {VISIBLE_GAMES.map((game) => (
                <div key={game.slug} className="flex items-start gap-2 py-1">
                  <Link href={game.href} className="shrink-0 font-medium text-fab-gold hover:underline w-32">{game.label}</Link>
                  <span>{game.description}</span>
                </div>
              ))}
            </div>
            <p className="text-sm text-fab-muted mb-3">
              In FaBdoku, every hero or card must satisfy both its row and its column (class, talent, cost, set, etc.).
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Scoring</span> — Each correct cell earns 1 point
                (max 9/9). Your score and number of games played appear as a badge on your profile card.
              </p>
              <p>
                <span className="font-medium text-fab-text">Streaks</span> — Win streaks are tracked across
                consecutive days. Your current streak and best streak are shown in your FaBdoku stats.
              </p>
              <p>
                <span className="font-medium text-fab-text">Uniqueness</span> — After completing the puzzle,
                you can see how common each of your picks was compared to other players. Lower percentages
                mean more unique choices.
              </p>
            </div>
          </section>

          {/* ─── Discord Bot ─── */}
          <section id="discord-bot">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Discord Bot</h2>
            <p className="text-sm text-fab-muted mb-3">
              The FaB Stats Discord bot lets you look up player stats, leaderboards, hero data, and more directly
              from any Discord server.{" "}
              <a
                href="https://discord.com/oauth2/authorize?client_id=1478583612537573479&permissions=0&scope=bot+applications.commands"
                target="_blank"
                rel="noopener noreferrer"
                className="text-fab-gold hover:underline"
              >
                Add to your server
              </a>
              {" · "}
              <a
                href="https://discord.gg/WPP5aqCUHY"
                target="_blank"
                rel="noopener noreferrer"
                className="text-fab-gold hover:underline"
              >
                Join the Discord
              </a>
            </p>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Player Lookup</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/stats &lt;username&gt;</code> — Overall record, win rate, power level, streaks, top hero, and events played.</p>
              <p><code className="text-fab-gold">/hero &lt;username&gt; &lt;hero&gt;</code> — Stats with a specific hero: W/L/D, win rate, and matchup breakdown.</p>
              <p><code className="text-fab-gold">/recent &lt;username&gt;</code> — Last 10 matches with results, heroes, and opponents.</p>
              <p><code className="text-fab-gold">/event &lt;username&gt; [name]</code> — Most recent event (or search by name): round-by-round results, format, and record.</p>
              <p><code className="text-fab-gold">/opponents &lt;username&gt;</code> — Top 10 most-played opponents with W/L records.</p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Comparison</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/compare &lt;player1&gt; &lt;player2&gt;</code> — Side-by-side comparison of two players&apos; stats.</p>
              <p><code className="text-fab-gold">/h2h &lt;opponent&gt;</code> — Your head-to-head record vs an opponent (requires <code>/link</code>).</p>
              <p><code className="text-fab-gold">/matchup &lt;your_hero&gt; &lt;vs_hero&gt;</code> — Your personal record in a specific hero matchup (requires <code>/link</code>).</p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Community</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/leaderboard [category] [sort]</code> — Community leaderboard for any ranking category. Supports autocomplete search.</p>
              <p><code className="text-fab-gold">/meta</code> — Current season&apos;s Top 8 hero breakdown across the community.</p>
              <p><code className="text-fab-gold">/herolist [sort]</code> — Community hero tier list sorted by matches, win rate, or players.</p>
              <p><code className="text-fab-gold">/community-matchup &lt;hero1&gt; &lt;hero2&gt; [format]</code> — Community win rates for a hero matchup across all FaB Stats players. Supports autocomplete.</p>
              <p><code className="text-fab-gold">/digest</code> — Post a daily or weekly community digest in the current channel (requires Manage Channels).</p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Daily Games</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/daily &lt;game&gt;</code> — Today&apos;s community results for a daily game.</p>
              <p><code className="text-fab-gold">/puzzleboard &lt;game&gt;</code> — Puzzle leaderboard.</p>
              <p><code className="text-fab-gold">/fabdoku [username]</code> — A player&apos;s FaBdoku stats, or your own once linked.</p>
              <p><code className="text-fab-gold">/crossword [username]</code> — A player&apos;s Crossword stats, or your own once linked.</p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Weekly Armory Recaps</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/armory-subscribe</code> — Opt in (or out) of weekly armory stat recaps for your server. Requires <code>/link</code> first.</p>
              <p><code className="text-fab-gold">/armory-channel</code> — Set the current channel as the destination for weekly armory recap posts (requires Manage Channels).</p>
            </div>
            <p className="text-xs text-fab-dim mt-2">
              Every Sunday at 6 PM, the bot automatically posts a recap showing each subscriber&apos;s armory win-loss
              record and heroes for the week. Players who didn&apos;t play that week are silently omitted. Results are
              pulled from your FaB Stats match data — just import your matches as usual and the bot picks them up automatically.
            </p>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Account</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/link &lt;username&gt;</code> — Link your Discord account to your FaB Stats profile. Required for <code>/h2h</code>, <code>/matchup</code>, and <code>/armory-subscribe</code>.</p>
              <p><code className="text-fab-gold">/unlink</code> — Remove the link between your Discord and FaB Stats accounts.</p>
              <p><code className="text-fab-gold">/manage-link @user [action] [username]</code> — View, set, or remove a player&apos;s Discord–FaB Stats link. Requires Manage Server permission or bot owner.</p>
            </div>

            <h3 className="text-sm font-semibold text-fab-text mt-4 mb-2">Utility</h3>
            <div className="space-y-1.5 text-sm text-fab-muted">
              <p><code className="text-fab-gold">/card &lt;name&gt;</code> — Look up a Flesh and Blood card.</p>
              <p><code className="text-fab-gold">/help</code> — List all available commands.</p>
              <p><code className="text-fab-gold">/invite</code> — Get the bot invite link to add it to another server.</p>
              <p><code className="text-fab-gold">/botstats</code> — Bot info: server count, uptime, and ping.</p>
            </div>
          </section>

          {/* ─── Showcase & Pinned ─── */}
          <section id="showcase">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Showcase & Pinned</h2>
            <p className="text-sm text-fab-muted mb-3">
              Customize your profile with two configurable sections: Pinned (top) and Showcase (below).
              Each section has a budget of 12 points — most cards cost 1 point (half-width), achievements cost 2 (full-width).
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Card types</span> — Featured Match, Hero Spotlight,
                Best Finish, Rivalry, Event Recap, Achievements, Stat Highlight, Format Mastery, Event Types,
                Streaks, Recent Form, and Rankings.
              </p>
              <p>
                <span className="font-medium text-fab-text">Rankings card</span> — Shows your current leaderboard
                positions (top 8). If you drop off a leaderboard, that position automatically disappears from the card.
              </p>
              <p>
                <span className="font-medium text-fab-text">Editing</span> — Click Edit to rearrange, add, or
                remove cards. Changes save automatically. Each card type can be configured — pick a specific
                match, hero, event, or stat to highlight.
              </p>
            </div>
          </section>

          {/* ─── On This Day ─── */}
          <section id="on-this-day">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">On This Day</h2>
            <p className="text-sm text-fab-muted mb-3">
              The On This Day widget shows matches you played on today&apos;s date in previous years.
              See your record, opponents, heroes, and events from past years at a glance.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Placement detection</span> — If you made
                a top-cut at an event, On This Day automatically detects your placement (Champion,
                Finalist, Top 4, or Top 8) and shows a badge on the card. The badge appears in the
                collapsed header too.
              </p>
              <p>
                <span className="font-medium text-fab-text">Round ordering</span> — Rounds are sorted
                in natural order: swiss rounds first (R1, R2, …), then playoffs (QF, SF, F).
                Playoff rounds are highlighted in purple so they stand out.
              </p>
              <p>
                <span className="font-medium text-fab-text">Shareable</span> — Capture your On This Day
                memories as an image to share on social media. The share card includes your record and
                match details for each year.
              </p>
            </div>
          </section>

          {/* ─── Community Meta ─── */}
          <section id="community-meta">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Community Meta</h2>
            <p className="text-sm text-fab-muted mb-3">
              The Meta page aggregates data across all public players to show which heroes are most
              played and have the highest win rates. Filter by format and event type to see how the
              meta shifts across different competitive tiers. Data updates as players import matches.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <Link href="/heroes" className="font-medium text-fab-gold hover:underline">Heroes</Link> — A page for every
                hero: win rate by format, the last 90 days, and matchups. Counted once a week. The meta of{" "}
                <Link href="/meta/classic-constructed" className="font-medium text-fab-gold hover:underline">Classic Constructed</Link> and{" "}
                <Link href="/meta/silver-age" className="font-medium text-fab-gold hover:underline">Silver Age</Link> is on
                a page of its own as well.
              </p>
              <p>
                <Link href="/matchups" className="font-medium text-fab-gold hover:underline">Matchup Matrix</Link> — Hero
                against hero win rates, by format, event type, and period.
              </p>
              <p>
                <Link href="/meta/reports" className="font-medium text-fab-gold hover:underline">Reports</Link> — What moved
                in the last 7 or 30 days.
              </p>
              <p>
                <Link href="/meta/snapshot" className="font-medium text-fab-gold hover:underline">Snapshot</Link> and{" "}
                <Link href="/meta/hot-takes" className="font-medium text-fab-gold hover:underline">Hot Takes</Link> — Cards
                about the current meta, made for sharing.
              </p>
              <p>
                <Link href="/archive" className="font-medium text-fab-gold hover:underline">Event Archive</Link> — Top 8s
                from official coverage of major events, with heroes and decklists.
              </p>
            </div>
          </section>

          {/* ─── Tournament Stats ─── */}
          <section id="tournaments">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Tournament Stats</h2>
            <p className="text-sm text-fab-muted">
              Tournament Stats focuses on your own competitive events rather than a featured tournament feed.
              It groups rated and high-tier events, tracks records by round, summarizes top cuts and finals,
              and can be filtered by format, event type, and hero from the Home workspace.
            </p>
          </section>

          {/* ─── Teams & Groups ─── */}
          <section id="teams">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Teams &amp; Groups</h2>
            <p className="text-sm text-fab-muted mb-3">
              Create or join a team to track combined stats, showcase tournament results, and represent
              your squad across the site. You need 15 logged matches to create one.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Team Page</span> — Each team gets a public page
                at <span className="text-fab-gold">fabstats.net/teams/yourteam</span> showing aggregate stats
                (matches, win rate, events, top 8s, best streak), recent accomplishments with member photos,
                trophy case, hero breakdown, armory garden, and a full roster with individual stats.
              </p>
              <p>
                <span className="font-medium text-fab-text">Customization</span> — Upload a team icon and background
                image, choose an accent color (9 presets or custom), set a description, and pick between open join
                or invite-only.
              </p>
              <p>
                <span className="font-medium text-fab-text">Roles</span> — Owner, Admin, and Member. Owners can
                transfer ownership, manage settings, and disband. Admins can invite, kick, and edit settings.
                Members appear on the roster and contribute to team stats.
              </p>
              <p>
                <span className="font-medium text-fab-text">Team Badge</span> — Your team badge appears next to
                your name on the leaderboard, your profile, and in the activity feed.
              </p>
              <p>
                <span className="font-medium text-fab-text">Share Card</span> — Generate a themed team card image
                showing stats, roster, tournament results, and top heroes. Share via clipboard, native share sheet,
                or download as PNG.
              </p>
              <p>
                <span className="font-medium text-fab-text">Filters</span> — Filter all team stats by format,
                event type, hero, and tier. Stats, placements, and trophy case all update with the active filters.
              </p>
              <p>
                <span className="font-medium text-fab-text">Privacy</span> — Teams can be set to public or private.
                Private teams are hidden from browse and search but accessible via direct link.
              </p>
              <p>
                <Link href="/group" className="font-medium text-fab-gold hover:underline">Groups</Link> — A casual version
                of teams. Join as many as you want and pool your stats; there is no badge on your profile.
              </p>
            </div>
          </section>

          {/* ─── Leagues & Stores ─── */}
          <section id="leagues">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Leagues &amp; Stores</h2>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <Link href="/leagues" className="font-medium text-fab-gold hover:underline">Leagues</Link> — Community-run
                armory leagues. Players join, play armory events as normal at any participating store, and the standings
                update from their imported matches. Organizers pick the stores, dates, and scoring, and can close a
                season and start the next.
              </p>
              <p>
                <Link href="/stores" className="font-medium text-fab-gold hover:underline">Stores</Link> — Every store a
                player has logged a match at has its own page. Stores appear by themselves from imported matches.
              </p>
            </div>
          </section>

          {/* ─── More Tools ─── */}
          <section id="more-tools">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">More Tools</h2>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <Link href="/tierlist" className="font-medium text-fab-gold hover:underline">Tier Lists</Link> — Rank heroes,
                cards, or spoilers in drag-and-drop tiers, then save and share.
              </p>
              <p>
                <Link href="/wrapped" className="font-medium text-fab-gold hover:underline">Season Wrapped</Link> — Your year
                as a booster pack: cards about your record, main hero, rival, best streak, and biggest result. How rare
                they are depends on where your numbers stand among all players. The last card is a cold foil to share
                with a link, a picture, or a video.
              </p>
              <p>
                <Link href="/share-stats" className="font-medium text-fab-gold hover:underline">Share My Stats</Link> — A
                snapshot to share: rating tier, top heroes, toughest matchups, and recent form.
              </p>
              <p>
                <Link href="/insights" className="font-medium text-fab-gold hover:underline">AI Insights</Link> — Ask about
                your stats, the community meta, or card rules. Beta, a few questions a day.
              </p>
              <p>
                <Link href="/scout" className="font-medium text-fab-gold hover:underline">Player Scout</Link> — Find players
                by playstyle: describe who you&apos;re looking for, or start from a player you know.
              </p>
            </div>
          </section>

          {/* ─── Privacy ─── */}
          <section id="privacy">
            <h2 className="text-xl font-semibold text-fab-text mb-3 pb-2 border-b border-fab-border">Privacy</h2>
            <p className="text-sm text-fab-muted mb-3">
              You choose who sees your profile when you sign up. It starts out public, which puts you on
              the Leaderboard and lets others find you via Search. You can change it in Settings at any time.
            </p>
            <div className="space-y-2 text-sm text-fab-muted">
              <p>
                <span className="font-medium text-fab-text">Public profiles</span> — Your stats, hero breakdown, and events are visible to anyone.
                Opponent names are hidden on public profiles to protect their privacy. If an opponent has
                opted in via &quot;Show name on profiles&quot; in their settings, their name will be visible.
              </p>
              <p>
                <span className="font-medium text-fab-text">Friends-only</span> — A middle ground between public and private. Only accepted friends can see your stats.
                Non-friends see a locked profile message.
              </p>
              <p>
                <span className="font-medium text-fab-text">Private profiles</span> — Only you can see your data. You won&apos;t appear on the Leaderboard, in the feed, or in search results.
                Your matches still count in totals that name nobody, like the number of matches at a store.
              </p>
              <p>
                <span className="font-medium text-fab-text">Hide from Guests</span> — An optional toggle in
                Settings that hides your profile, search results, and leaderboard entry from visitors who
                aren&apos;t logged in. Store pages, which look the same to everyone, won&apos;t list you either. Disabled by default.
              </p>
            </div>
          </section>

        </div>

        {/* Back to top */}
        <div className="mt-14 pt-6 border-t border-fab-border text-center">
          <a href="#" className="text-xs text-fab-muted hover:text-fab-text transition-colors">
            Back to top
          </a>
        </div>
      </div>
      </div>
    </div>
  );
}
