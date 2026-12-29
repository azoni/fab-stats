"use client";
import { useMemo, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard, GuardSkeleton } from "@/components/auth/AuthGuard";
import { NewerMatchesHint } from "@/components/wrapped/NewerMatchesHint";
import type { Binder as BinderPage } from "@/components/wrapped/pack/Binder";
import { useYearPack } from "@/components/wrapped/useYearPack";
import { WrappedInvite } from "@/components/wrapped/WrappedInvite";
import { useAuth } from "@/contexts/AuthContext";
import { useMatches } from "@/hooks/useMatches";
import { MIN_WRAPPED_MATCHES, getDefaultWrappedYear, getWrappedSeason, getWrappedYears } from "@/lib/wrapped";
import { getHeroByName } from "@/lib/heroes";
import { HeroImg } from "@/components/heroes/HeroImg";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { localDate } from "@/lib/constants";

// If its code doesn't arrive, the numbers below are still there
const Binder = dynamic<ComponentProps<typeof BinderPage>>(() => import("@/components/wrapped/pack/Binder").then((m) => m.Binder, () => () => null), {
  ssr: false,
  loading: () => <div className="mx-auto aspect-[5/7] w-full max-w-xl animate-pulse rounded-xl bg-fab-surface/60" />,
});

const COLORS = {
  gold: "#c9a84c",
  win: "#22c55e",
  loss: "#ef4444",
  draw: "#eab308",
  muted: "#888899",
  border: "#2a2a3e",
  surface: "#141420",
};

const FORMAT_COLORS = [
  "#c9a84c",
  "#8b1a1a",
  "#22c55e",
  "#6366f1",
  "#eab308",
  "#ec4899",
  "#14b8a6",
];

function Section({
  children,
  accent = false,
}: {
  children: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <section
      className={`py-12 px-4 ${
        accent
          ? "bg-fab-gold/[0.03] border-y border-fab-gold/10"
          : ""
      }`}
    >
      <div className="max-w-2xl mx-auto text-center">{children}</div>
    </section>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs uppercase tracking-[0.2em] text-fab-muted mb-2">
      {children}
    </p>
  );
}

function BigNumber({
  children,
  color = "text-fab-gold",
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return <p className={`text-6xl font-black ${color} mb-1`}>{children}</p>;
}

function Subtitle({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-fab-dim mt-1">{children}</p>;
}

function HeroImage({ heroName }: { heroName: string }) {
  const hero = getHeroByName(heroName);
  if (!hero) return null;
  return (
    <div className="relative inline-block mb-4">
      <div className="absolute inset-0 rounded-xl bg-fab-gold/20 blur-xl" />
      <HeroImg name={hero.name} size="lg" />
    </div>
  );
}

/** The other years, for a player with more than one to look back on. */
function YearLinks({ years, current }: { years: string[]; current: string }) {
  const others = years.filter((y) => y !== current);
  if (others.length === 0) return null;
  return (
    <p className="mt-6 text-sm text-fab-dim">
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
function PackButton({ year, opened, show }: Pick<ReturnType<typeof useYearPack>, "opened" | "show"> & { year: string }) {
  return (
    <button
      type="button"
      onClick={() => show(opened ? "year" : undefined)}
      className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-fab-gold px-6 text-base font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
    >
      {opened ? "Share my foil" : `Open my ${year} pack`}
    </button>
  );
}

/** What visitors ask before they sign up. In the HTML, for search engines and AI assistants as well. */
function Questions({ players, season }: { players: number; season: string | null }) {
  const year = season ?? "year";
  const questions = [
    {
      ask: `When does my ${season ? `${season} ` : ""}pack come?`,
      answer: `As soon as ${MIN_WRAPPED_MATCHES} of your matches from the year are here. In December and January it opens by itself on your next visit to the home page, and it stays on this page for good. Every import adds to it.`,
    },
    {
      ask: "Where do the numbers come from?",
      answer: "From your own match history in GEM, the event software of Flesh and Blood. You import it once with a browser extension or a bookmark, and nobody has to type in a match.",
    },
    {
      ask: "What makes a card Majestic or Legendary?",
      answer: `Real numbers. Your year is compared with the ${season ?? "2026"} of ${players.toLocaleString("en-US")} players on FaB Stats: ahead of half of them is Super Rare, of 75% Majestic, of 90% Legendary, and of 98% Fabled.`,
    },
    {
      ask: "Who sees my cards?",
      answer: `Only you, until you share the foil. It names neither opponents nor stores, and you decide whether it shows your win rate.`,
    },
  ];
  return (
    <section aria-label={`Questions about the pack of your ${year}`} className="mt-8 grid gap-x-10 gap-y-6 px-1 sm:grid-cols-2 sm:px-2">
      {questions.map(({ ask, answer }) => (
        <div key={ask}>
          <h2 className="text-lg font-bold leading-snug text-fab-text">{ask}</h2>
          <p className="mt-1.5 text-sm leading-6 text-fab-muted">{answer}</p>
        </div>
      ))}
    </section>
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

  if (!isLoaded) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-fab-surface rounded animate-pulse" />
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 bg-fab-surface rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  if (!pack.contents)
    return (
      <>
        <WrappedInvite year={year} signedIn asPage played={pack.played} />
        <YearLinks years={years} current={year} />
        <Questions season={season} players={players} />
      </>
    );

  const { stats } = pack.contents;
  const hasPlayoffs =
    stats.playoffAppearances.top8 +
      stats.playoffAppearances.top4 +
      stats.playoffAppearances.finals >
    0;

  const formatDate = (d: string) => {
    return localDate(d).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-6">
      {/* ── Header ──────────────────────────────────────────────── */}
      <section className="px-4 pb-12 pt-9 sm:px-6 xl:px-10 xl:py-12 bg-gradient-to-b from-fab-gold/[0.08] to-transparent border-b border-fab-gold/10">
        <div className="mx-auto grid max-w-6xl items-center gap-x-12 gap-y-7 text-center xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] xl:text-left">
          <div className="xl:self-end">
            <h1 className="text-4xl sm:text-5xl font-black text-fab-gold mb-2">
              Your {year} Season
            </h1>
            <p className="text-fab-dim text-lg">
              {formatDate(stats.dateRange.first)} &mdash;{" "}
              {formatDate(stats.dateRange.last)}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 xl:justify-start">
              <PackButton year={year} opened={pack.opened} show={pack.show} />
              {pack.opened && (
                <button type="button" onClick={() => pack.show()} className="min-h-[44px] px-1 text-sm font-semibold text-fab-gold hover:underline">
                  Open the pack again
                </button>
              )}
            </div>
            <NewerMatchesHint matches={pack.yearMatches} className="mt-3" />
          </div>
          <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1">
            <Binder contents={pack.contents} opened={pack.opened} onPick={pack.show} />
          </div>
          <div className="xl:self-start">
            <div className="flex justify-center gap-8 xl:justify-start">
              <div>
                <p className="text-3xl font-black text-fab-text">
                  {stats.totalMatches}
                </p>
                <p className="text-xs text-fab-muted">Matches</p>
              </div>
              <div>
                <p className="text-3xl font-black text-fab-text">
                  {stats.totalEvents}
                </p>
                <p className="text-xs text-fab-muted">Events</p>
              </div>
              <div>
                <p className="text-3xl font-black text-fab-text">
                  {stats.formatBreakdown.length}
                </p>
                <p className="text-xs text-fab-muted">Formats</p>
              </div>
            </div>
            <YearLinks years={years} current={year} />
          </div>
        </div>
      </section>

      {/* ── The Record ──────────────────────────────────────────── */}
      <Section accent>
        <Label>The Record</Label>
        <BigNumber
          color={stats.record.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}
        >
          {stats.record.winRate.toFixed(1)}%
        </BigNumber>
        <p className="text-xl font-bold text-fab-text">
          {stats.record.wins}W &ndash; {stats.record.losses}L
          {stats.record.draws > 0 ? ` \u2013 ${stats.record.draws}D` : ""}
        </p>
        <Subtitle>
          {stats.record.winRate >= 60
            ? "Dominant. Absolutely dominant."
            : stats.record.winRate >= 50
              ? "Above the line. Solid year."
              : stats.record.winRate >= 40
                ? "Room to grow. The grind continues."
                : "A year of learning. Every loss is a lesson."}
        </Subtitle>
      </Section>

      {/* ── Your Main ───────────────────────────────────────────── */}
      {stats.mostPlayedHero && (
        <Section>
          <Label>Your Main</Label>
          <HeroImage heroName={stats.mostPlayedHero.name} />
          <p className="text-3xl font-black text-fab-text mb-1">
            {stats.mostPlayedHero.name}
          </p>
          <p className="text-fab-muted">
            {stats.mostPlayedHero.matches} matches &bull;{" "}
            <span
              className={
                stats.mostPlayedHero.winRate >= 50
                  ? "text-fab-win"
                  : "text-fab-loss"
              }
            >
              {stats.mostPlayedHero.winRate.toFixed(0)}% win rate
            </span>
          </p>
          <Subtitle>The hero you kept coming back to</Subtitle>
        </Section>
      )}

      {/* ── The Ace ─────────────────────────────────────────────── */}
      {stats.bestHero &&
        stats.bestHero.name !== stats.mostPlayedHero?.name && (
          <Section accent>
            <Label>The Ace</Label>
            <HeroImage heroName={stats.bestHero.name} />
            <p className="text-3xl font-black text-fab-text mb-1">
              {stats.bestHero.name}
            </p>
            <p className="text-fab-muted">
              {stats.bestHero.winRate.toFixed(0)}% win rate &bull;{" "}
              {stats.bestHero.matches} matches
            </p>
            <Subtitle>Your highest win rate hero (5+ matches)</Subtitle>
          </Section>
        )}

      {/* ── The Rival ───────────────────────────────────────────── */}
      {stats.rival && (
        <Section>
          <Label>The Rival</Label>
          <BigNumber>{stats.rival.matches}</BigNumber>
          <p className="text-xl font-bold text-fab-text mb-1">
            matches vs {stats.rival.name}
          </p>
          <p className="text-fab-muted">
            <span className="text-fab-win">{stats.rival.wins}W</span>
            {" \u2013 "}
            <span className="text-fab-loss">{stats.rival.losses}L</span>
          </p>
          <Subtitle>Your most frequent opponent</Subtitle>
        </Section>
      )}

      {/* ── The Nemesis ─────────────────────────────────────────── */}
      {stats.nemesis &&
        stats.nemesis.name !== stats.rival?.name && (
          <Section accent>
            <Label>The Nemesis</Label>
            <BigNumber color="text-fab-loss">
              {stats.nemesis.winRate.toFixed(0)}%
            </BigNumber>
            <p className="text-xl font-bold text-fab-text mb-1">
              vs {stats.nemesis.name}
            </p>
            <p className="text-fab-muted">
              {stats.nemesis.wins}W &ndash; {stats.nemesis.losses}L in{" "}
              {stats.nemesis.matches} games
            </p>
            <Subtitle>Your toughest opponent (3+ games)</Subtitle>
          </Section>
        )}

      {/* ── On Fire ─────────────────────────────────────────────── */}
      <Section>
        <Label>On Fire</Label>
        <BigNumber color="text-fab-win">{stats.longestWinStreak}</BigNumber>
        <p className="text-xl font-bold text-fab-text">
          consecutive wins
        </p>
        <Subtitle>
          {stats.longestWinStreak >= 10
            ? "Unstoppable. The table was yours."
            : stats.longestWinStreak >= 5
              ? "A hot streak to remember."
              : "Every win streak starts with one."}
        </Subtitle>
      </Section>

      {/* ── Rock Bottom ─────────────────────────────────────────── */}
      {stats.longestLossStreak > 0 && (
        <Section accent>
          <Label>Rock Bottom</Label>
          <BigNumber color="text-fab-loss">
            {stats.longestLossStreak}
          </BigNumber>
          <p className="text-xl font-bold text-fab-text">
            consecutive losses
          </p>
          <Subtitle>
            {stats.longestLossStreak >= 8
              ? "Pain builds character. You came back stronger."
              : stats.longestLossStreak >= 4
                ? "Dark times. But you survived."
                : "Barely a scratch."}
          </Subtitle>
        </Section>
      )}

      {/* ── Format Breakdown ────────────────────────────────────── */}
      {stats.formatBreakdown.length > 0 && (
        <Section>
          <Label>Format Breakdown</Label>
          {stats.favoriteFormat && (
            <>
              <p className="text-2xl font-black text-fab-text mb-1">
                {stats.favoriteFormat.name}
              </p>
              <p className="text-fab-muted mb-6">
                {stats.favoriteFormat.count} matches &bull;{" "}
                <span
                  className={
                    stats.favoriteFormat.winRate >= 50
                      ? "text-fab-win"
                      : "text-fab-loss"
                  }
                >
                  {stats.favoriteFormat.winRate.toFixed(0)}% win rate
                </span>
              </p>
            </>
          )}
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.formatBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  dataKey="count"
                  nameKey="name"
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {stats.formatBreakdown.map((_, i) => (
                    <Cell
                      key={i}
                      fill={FORMAT_COLORS[i % FORMAT_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: COLORS.surface,
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 8,
                    color: "#e5e5e5",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Section>
      )}

      {/* ── Home Turf ───────────────────────────────────────────── */}
      {stats.homeVenue && (
        <Section accent>
          <Label>Home Turf</Label>
          <p className="text-3xl font-black text-fab-text mb-1">
            {stats.homeVenue.name}
          </p>
          <p className="text-fab-muted">
            {stats.homeVenue.matches} matches &bull;{" "}
            <span
              className={
                stats.homeVenue.winRate >= 50
                  ? "text-fab-win"
                  : "text-fab-loss"
              }
            >
              {stats.homeVenue.winRate.toFixed(0)}% win rate
            </span>
          </p>
          <Subtitle>Your most visited venue</Subtitle>
        </Section>
      )}

      {/* ── Event Grinder ───────────────────────────────────────── */}
      {stats.eventTypeBreakdown.length > 0 && (
        <Section>
          <Label>Event Grinder</Label>
          <p className="text-2xl font-black text-fab-text mb-6">
            {stats.totalEvents} events across{" "}
            {stats.eventTypeBreakdown.length} event types
          </p>
          <div className="space-y-3 text-left">
            {stats.eventTypeBreakdown.map((et) => (
              <div key={et.type}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-fab-text font-semibold">
                    {et.type}
                  </span>
                  <span className="text-fab-dim">
                    {et.count} matches &bull;{" "}
                    <span
                      className={
                        et.winRate >= 50 ? "text-fab-win" : "text-fab-loss"
                      }
                    >
                      {et.winRate.toFixed(0)}%
                    </span>
                  </span>
                </div>
                <div className="h-2 bg-fab-bg rounded-full overflow-hidden">
                  <div
                    className="h-full bg-fab-win rounded-full"
                    style={{ width: `${et.winRate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* ── Month by Month ──────────────────────────────────────── */}
      <Section accent>
        <Label>Month by Month</Label>
        {stats.bestMonth && (
          <p className="text-lg text-fab-text mb-4">
            Best month:{" "}
            <span className="font-bold text-fab-gold">
              {stats.bestMonth.month}
            </span>{" "}
            with{" "}
            <span className="text-fab-win">
              {stats.bestMonth.winRate.toFixed(0)}% win rate
            </span>{" "}
            across {stats.bestMonth.matches} matches
          </p>
        )}
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.monthlyData}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={COLORS.border}
              />
              <XAxis
                dataKey="month"
                tick={{ fill: COLORS.muted, fontSize: 11 }}
              />
              <YAxis tick={{ fill: COLORS.muted, fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 8,
                  color: "#e5e5e5",
                }}
                formatter={(value, name) => [
                  value,
                  name === "wins" ? "Wins" : "Total Matches",
                ]}
              />
              <Bar dataKey="wins" fill={COLORS.win} name="wins" />
              <Bar
                dataKey="matches"
                fill={COLORS.gold}
                name="matches"
                opacity={0.3}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Section>

      {/* ── Playoff Spotlight ───────────────────────────────────── */}
      {hasPlayoffs && (
        <Section>
          <Label>Playoff Spotlight</Label>
          <p className="text-2xl font-black text-fab-text mb-6">
            You made the cut
          </p>
          <div className="flex justify-center gap-8">
            {stats.playoffAppearances.top8 > 0 && (
              <div>
                <p className="text-4xl font-black text-orange-400">
                  {stats.playoffAppearances.top8}
                </p>
                <p className="text-xs text-fab-muted">Top 8s</p>
              </div>
            )}
            {stats.playoffAppearances.top4 > 0 && (
              <div>
                <p className="text-4xl font-black text-amber-400">
                  {stats.playoffAppearances.top4}
                </p>
                <p className="text-xs text-fab-muted">Top 4s</p>
              </div>
            )}
            {stats.playoffAppearances.finals > 0 && (
              <div>
                <p className="text-4xl font-black text-yellow-400">
                  {stats.playoffAppearances.finals}
                </p>
                <p className="text-xs text-fab-muted">Finals</p>
              </div>
            )}
          </div>
          <Subtitle>
            {stats.playoffAppearances.finals > 0
              ? "Championship material."
              : "Contender status unlocked."}
          </Subtitle>
        </Section>
      )}

      {/* ── Footer ──────────────────────────────────────────────── */}
      <section className="py-12 px-4 text-center border-t border-fab-border">
        <p className="text-fab-gold text-2xl mb-2">&#9876;</p>
        <p className="text-fab-dim text-sm">
          FaB Stats &bull; {year} Season Wrapped
        </p>
        <div className="mt-5">
          <PackButton year={year} opened={pack.opened} show={pack.show} />
        </div>
      </section>

      {pack.window}
    </div>
  );
}
