"use client";
import { useMemo, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard, GuardSkeleton } from "@/components/auth/AuthGuard";
import css from "@/components/wrapped/case.module.css";
import { NewerMatchesHint } from "@/components/wrapped/NewerMatchesHint";
import type { Binder as BinderPage } from "@/components/wrapped/pack/Binder";
import { packFonts } from "@/components/wrapped/pack/fonts";
import plates from "@/components/wrapped/plates.module.css";
import { Questions } from "@/components/wrapped/Questions";
import { useYearPack } from "@/components/wrapped/useYearPack";
import { WrappedInvite } from "@/components/wrapped/WrappedInvite";
import { YearLedger, YearRecord } from "@/components/wrapped/YearBook";
import book from "@/components/wrapped/year-book.module.css";
import { useAuth } from "@/contexts/AuthContext";
import { useMatches } from "@/hooks/useMatches";
import { getDefaultWrappedYear, getWrappedSeason, getWrappedYears } from "@/lib/wrapped";
import { span } from "@/lib/wrapped-cards";

// If its code doesn't arrive, the numbers below are still there
const Binder = dynamic<ComponentProps<typeof BinderPage>>(
  () =>
    import("@/components/wrapped/pack/Binder").then(
      (m) => m.Binder,
      () => () => null,
    ),
  {
    ssr: false,
    loading: () => <div className="mx-auto aspect-[5/7] w-full max-w-xl animate-pulse rounded-xl bg-fab-surface/60" />,
  },
);

/** The other years, for a player with more than one to look back on. */
function YearLinks({ years, current }: { years: string[]; current: string }) {
  const others = years.filter((y) => y !== current);
  if (others.length === 0) return null;
  return (
    <p className="mt-6 text-base text-fab-dim">
      Other years:{" "}
      {others.map((y, i) => (
        <span key={y}>
          {i > 0 && " \u00b7 "}
          <Link href={`/wrapped?year=${y}`} className="text-fab-gold hover:underline">
            {y}
          </Link>
        </span>
      ))}
    </p>
  );
}

/** To the foil for sharing, or first of all to the sealed pack */
function PackButton({
  year,
  opened,
  show,
}: Pick<ReturnType<typeof useYearPack>, "opened" | "show"> & { year: string }) {
  return (
    <button
      type="button"
      onClick={() => show(opened ? "year" : undefined)}
      className={`${plates.plate} ${plates.gold}`}
    >
      {opened ? "Share my foil" : `Open my ${year} pack`}
    </button>
  );
}

interface Season {
  season: string | null;
  /** How many were counted for the rarities */
  players: number;
}

/** Like the home page: visitors read what this is in the HTML, known players see the loading view instead. */
export function WrappedPageContent({ season, players }: Season) {
  const { user, isGuest, loading } = useAuth();
  if (user || isGuest)
    return (
      <AuthGuard>
        <YearInReview season={season} players={players} />
      </AuthGuard>
    );
  return (
    <>
      <div className={loading ? "for-visitors" : undefined}>
        <WrappedInvite year={season} signedIn={false} asPage />
        <Questions season={season} players={players} />
      </div>
      {loading && (
        <div className="for-known">
          <GuardSkeleton />
        </div>
      )}
    </>
  );
}

function YearInReview({ season, players }: Season) {
  const { matches, isLoaded } = useMatches();
  const searchParams = useSearchParams();
  const years = useMemo(() => getWrappedYears(matches), [matches]);
  const defaultYear = useMemo(() => getDefaultWrappedYear(matches), [matches]);
  const year = searchParams.get("year") || defaultYear;

  // Who comes here before opening the pack wants to see it
  const pack = useYearPack(matches, year, isLoaded && year === getWrappedSeason() ? "until opened" : undefined);

  if (!isLoaded) return <div aria-busy="true" className={`${css.case} ${css.wide} min-h-[44rem]`} />;

  if (!pack.contents)
    return (
      <>
        <WrappedInvite year={year} signedIn asPage played={pack.played} />
        <YearLinks years={years} current={year} />
        <Questions season={season} players={players} />
      </>
    );

  const { stats } = pack.contents;
  return (
    <div className={`${packFonts} ${css.case} ${css.wide} ${book.book}`}>
      <div className={book.top}>
        <div className={book.lead}>
          <h1 className={`${css.title} ${book.season}`}>Your {year} season</h1>
          <p className={`${css.text} mt-2 italic`}>{span(stats.dateRange.first, stats.dateRange.last)}</p>
          <div className={book.actions}>
            <PackButton year={year} opened={pack.opened} show={pack.show} />
            {pack.opened && (
              <button type="button" onClick={() => pack.show()} className={plates.link}>
                Open the pack again
              </button>
            )}
          </div>
          <NewerMatchesHint matches={pack.yearMatches} className="mt-3" />
        </div>
        <div className={book.binder}>
          <Binder contents={pack.contents} opened={pack.opened} onPick={pack.show} />
        </div>
        <YearRecord stats={stats} />
      </div>

      <YearLedger stats={stats} />

      <div className={book.end}>
        <PackButton year={year} opened={pack.opened} show={pack.show} />
        <YearLinks years={years} current={year} />
      </div>
      {pack.window}
    </div>
  );
}
