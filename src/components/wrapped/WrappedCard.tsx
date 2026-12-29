"use client";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChevronRight, Gift, Share2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { HeroImg } from "@/components/heroes/HeroImg";
import { MIN_WRAPPED_MATCHES, computeWrappedStats, countPlayed, getWrappedSeason, matchesOfYear } from "@/lib/wrapped";
import type { MatchRecord } from "@/types";
import { NewerMatchesHint } from "./NewerMatchesHint";

const WrappedShareModal = dynamic(() => import("./WrappedShareModal").then((m) => m.WrappedShareModal), { ssr: false });

const HIDDEN_KEY = "fab-wrapped-hidden";
const hiddenYear = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null;
  }
};

const BUTTON = "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-3.5 text-sm font-semibold transition-colors";

/** The way to the year in review, in December and January only. A player whose matches
 *  of the year are missing learns here what importing them gives. */
export function WrappedCard({ matches, afterImport }: {
  matches: MatchRecord[];
  /** Below the result of an import: only a review that's ready, and no way to hide it */
  afterImport?: boolean;
}) {
  const { profile } = useAuth();
  const [year] = useState(() => getWrappedSeason());
  const [hidden, setHidden] = useState(() => hiddenYear() === year);
  const [sharing, setSharing] = useState(false);

  const yearMatches = useMemo(() => (year ? matchesOfYear(matches, year) : []), [matches, year]);
  const played = useMemo(() => countPlayed(yearMatches), [yearMatches]);
  const ready = played >= MIN_WRAPPED_MATCHES;
  const stats = useMemo(() => (ready ? computeWrappedStats(yearMatches) : null), [ready, yearMatches]);

  if (!year || (afterImport ? !ready : hidden)) return null;

  function hide() {
    setHidden(true);
    try {
      localStorage.setItem(HIDDEN_KEY, year!);
    } catch {
      // Then it's back at the next visit
    }
  }

  const hero = stats?.mostPlayedHero;
  return (
    <section aria-label={`${year} Wrapped`} className="relative rounded-lg border border-fab-gold/35 bg-fab-gold/[0.07] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {hero ? (
            <HeroImg name={hero.name} size="lg" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-fab-gold/30 bg-fab-gold/10 text-fab-gold">
              <Gift className="h-5 w-5" />
            </span>
          )}
          <div className={`min-w-0 ${afterImport ? "" : "pr-7 sm:pr-0"}`}>
            <h2 className="text-base font-bold tracking-tight text-fab-text">
              {stats ? `Your ${year} Wrapped` : `Your ${year} Wrapped is waiting`}
            </h2>
            <p className="text-sm text-fab-muted">
              {stats
                ? `${stats.totalMatches.toLocaleString("en-US")} matches at ${stats.totalEvents} event${stats.totalEvents === 1 ? "" : "s"}.${hero ? ` Main hero: ${hero.name}.` : ""}`
                : played === 0
                  ? `There are no matches from ${year} here yet. Import them and see your year in one picture.`
                  : `Only ${played} match${played === 1 ? "" : "es"} from ${year} ${played === 1 ? "is" : "are"} here. Import the rest and see your year in one picture.`}
            </p>
            {stats && !afterImport && <NewerMatchesHint matches={yearMatches} className="mt-0.5" />}
          </div>
        </div>

        <div className={`flex gap-2 ${afterImport ? "" : "sm:pr-7"}`}>
          {stats ? (
            <>
              <Link href={`/wrapped?year=${year}`} className={`${BUTTON} flex-1 bg-fab-gold text-fab-bg hover:bg-fab-gold-light sm:flex-none`}>
                See my year <ChevronRight className="h-4 w-4" />
              </Link>
              <button type="button" onClick={() => setSharing(true)} className={`${BUTTON} border border-fab-gold/40 text-fab-gold hover:bg-fab-gold/10`}>
                <Share2 className="h-4 w-4" /> Share
              </button>
            </>
          ) : (
            <Link href="/import" className={`${BUTTON} flex-1 bg-fab-gold text-fab-bg hover:bg-fab-gold-light sm:flex-none`}>
              Import matches
            </Link>
          )}
        </div>
      </div>

      {!afterImport && (
        <button type="button" onClick={hide} aria-label="Hide this" title="Hide this" className="absolute right-1.5 top-1.5 rounded-md p-2 text-fab-dim transition-colors hover:text-fab-text">
          <X className="h-4 w-4" />
        </button>
      )}

      {sharing && stats && (
        <WrappedShareModal year={year} playerName={profile?.displayName} stats={stats} onClose={() => setSharing(false)} />
      )}
    </section>
  );
}
