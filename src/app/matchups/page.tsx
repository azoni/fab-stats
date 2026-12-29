import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CountingNote, LINK, PairTable, Panel } from "@/components/community/CommunityTables";
import { FORMAT_PAGES, largestMatchups } from "@/lib/community-numbers";
import MatchupsPageContent from "./MatchupsPageContent";

export const metadata: Metadata = {
  title: "Matchup Matrix: Flesh and Blood Hero Win Rates",
  description:
    "How often each Flesh and Blood hero wins against every other one, from the matches of FaB Stats players, by format, event type and period. Sign in to see your own matchups.",
};

export default function MatchupsPage() {
  return (
    <div className="space-y-8">
      {/* As high as the screen, so the tables below aren't in view and don't jump when the matrix arrives */}
      <div className="min-h-screen">
        <div className="mb-5">
          <h1 className="mb-1 text-2xl font-bold text-fab-text">Matchup Matrix</h1>
          <p className="text-sm leading-relaxed text-fab-muted">
            Find a hero pairing, compare your results and see the matches behind the numbers.
          </p>
        </div>
        <Suspense
          fallback={
            <p role="status" className="py-12 text-center text-sm text-fab-muted">
              Loading matchups…
            </p>
          }
        >
          <MatchupsPageContent />
        </Suspense>
      </div>
      <section className="space-y-4">
        <h2 className="text-lg font-bold tracking-tight text-fab-text">Most played matchups</h2>
        <p className="text-sm leading-6 text-fab-muted">
          All of a hero&apos;s matchups are on its own page, under{" "}
          <Link href="/heroes" className={LINK}>
            Heroes
          </Link>
          .
        </p>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {FORMAT_PAGES.map(({ format }) => (
            <Panel key={format} title={format} note="All time, current heroes">
              <PairTable pairs={largestMatchups(format, 15)} />
            </Panel>
          ))}
        </div>
        <CountingNote />
      </section>
    </div>
  );
}
