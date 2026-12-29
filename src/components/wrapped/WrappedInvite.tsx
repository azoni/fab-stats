"use client";
import Link from "next/link";
import type { WrappedStats } from "@/lib/wrapped";
import { PICTURE_HEIGHT, PICTURE_WIDTH, WrappedPicture } from "./WrappedPicture";

/** Made-up numbers, for the example picture. */
const EXAMPLE: WrappedStats = {
  totalMatches: 128,
  totalEvents: 34,
  dateRange: { first: "", last: "" },
  record: { wins: 74, losses: 52, draws: 2, winRate: 57.8 },
  heroesPlayed: 4,
  opponents: 71,
  mostPlayedHero: { name: "Dorinthea Ironsong", matches: 63, winRate: 60 },
  bestHero: null,
  rival: null,
  nemesis: null,
  longestWinStreak: 9,
  longestLossStreak: 0,
  formatBreakdown: [],
  favoriteFormat: null,
  homeVenue: null,
  eventTypeBreakdown: [],
  monthlyData: [],
  bestMonth: null,
  busiestMonth: { month: "Oct", matches: 21 },
  playoffAppearances: { top8: 3, top4: 1, finals: 0, titles: 0 },
};

const SCALE = 0.75;

/** What the year in review looks like and how to get one, for people without matches here. */
export function WrappedInvite({ year, signedIn, asPage }: {
  /** Null outside December and January: then it's about any year */
  year: string | null;
  signedIn: boolean;
  asPage?: boolean;
}) {
  const Title = asPage ? "h1" : "h2";
  return (
    <section className="overflow-hidden rounded-xl border border-fab-gold/30 bg-fab-surface/95 p-5 sm:p-6">
      <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between md:gap-10">
        <div className="max-w-xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-fab-gold">Season Wrapped</p>
          <Title className={`mt-1.5 font-black tracking-tight text-fab-text ${asPage ? "text-3xl sm:text-4xl" : "text-2xl"}`}>
            Your {year ?? "year"} in Flesh and Blood
          </Title>
          <p className="mt-3 text-sm leading-6 text-fab-muted sm:text-base">
            Your record, your main hero, your best streak, and the opponent you kept running into: the whole year on one
            page, with a picture to share.
          </p>
          <ol className="mt-4 space-y-1.5 text-sm leading-6 text-fab-muted">
            <li><span className="font-bold text-fab-gold">1.</span> {signedIn ? "Open the import page." : "Create a free account."}</li>
            <li><span className="font-bold text-fab-gold">2.</span> Import your GEM history with the browser extension or, on a phone, the bookmarklet.</li>
            <li><span className="font-bold text-fab-gold">3.</span> Open your Wrapped and share it.</li>
          </ol>
          <Link
            href={signedIn ? "/import" : "/login"}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-fab-gold px-5 py-2.5 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
          >
            Get my {year ?? "year"} Wrapped
          </Link>
        </div>

        <figure className="shrink-0">
          <div style={{ width: PICTURE_WIDTH * SCALE, height: PICTURE_HEIGHT * SCALE }}>
            <div aria-hidden="true" className="origin-top-left" style={{ transform: `scale(${SCALE})`, width: PICTURE_WIDTH }}>
              <WrappedPicture year={year ?? "Season"} playerName="Your Name" stats={EXAMPLE} />
            </div>
          </div>
          <figcaption className="mt-2 text-center text-xs text-fab-dim">An example with made-up numbers</figcaption>
        </figure>
      </div>
    </section>
  );
}
