import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CountingNote, FormatTable, LINK, MatchupTable, Panel } from "@/components/community/CommunityTables";
import { JsonLdScript } from "@/components/community/JsonLdScript";
import { HeroImg } from "@/components/heroes/HeroImg";
import { PageHero } from "@/components/ui/PageHero";
import {
  MIN_HERO_MATCHES,
  MIN_MATCHUP_MATCHES,
  MIN_RATE_MATCHES,
  RECENT_DAYS,
  communityNumbers,
  formatsOf,
  heroMatches,
  heroPageBySlug,
  heroPages,
  heroSentences,
  percent,
  rankedMatchups,
  winRate,
} from "@/lib/community-numbers";
import { heroHref } from "@/lib/heroes";
import { breadcrumbJsonLd } from "@/lib/kg/json-ld";
import { sharePicture } from "@/lib/share-picture";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => heroPages.map(({ hero }) => ({ slug: hero.cardIdentifier }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = heroPageBySlug((await params).slug);
  if (!page) return {};
  const { name, cardIdentifier } = page.hero;
  const all = page.numbers?.allTime.all;
  return {
    title: `${name}: Win Rate and Matchups`,
    description:
      all && all.matches >= MIN_RATE_MATCHES
        ? `${percent(winRate(all))} win rate in ${all.matches.toLocaleString("en-US")} Flesh and Blood matches. Formats, matchups and the last ${RECENT_DAYS} days of ${name}, counted from players' match logs.`
        : `Flesh and Blood stats of ${name}, counted from players' match logs.`,
    ...sharePicture(`/og/hero/${cardIdentifier}.png`, `Win rate and matchups of ${name}`),
    // Too little to read for somebody who comes from a search
    ...(heroMatches(page) < MIN_HERO_MATCHES && { robots: { index: false, follow: true } }),
  };
}

export default async function HeroStatsPage({ params }: Props) {
  const page = heroPageBySlug((await params).slug);
  if (!page) notFound();
  const { hero, numbers } = page;
  const all = numbers?.allTime.all;
  const recent = formatsOf(numbers?.recent);
  const matchups = formatsOf(numbers?.allTime)
    .map(([format]) => ({ format, list: rankedMatchups(numbers?.matchups[format]) }))
    .filter((m) => m.list.length > 0);
  const related = heroPages
    .filter((p) => p !== page && p.numbers && p.hero.classes.some((c) => hero.classes.includes(c)))
    .slice(0, 12);

  return (
    <div className="space-y-5">
      <JsonLdScript
        data={[
          breadcrumbJsonLd([
            { name: "FaB Stats", url: "https://www.fabstats.net/" },
            { name: "Heroes", url: "https://www.fabstats.net/heroes" },
            { name: hero.name, url: `https://www.fabstats.net${heroHref(hero.name)}` },
          ]),
        ]}
      />
      <p className="text-xs">
        <Link href="/heroes" className="text-fab-muted transition-colors hover:text-fab-text">
          ← All heroes
        </Link>
      </p>
      <PageHero
        eyebrow={[...hero.talents, ...hero.classes].join(" · ")}
        icon={<HeroImg name={hero.name} size="md" />}
        title={hero.name}
        metrics={
          all && [
            { label: "Win rate", value: all.matches >= MIN_RATE_MATCHES ? percent(winRate(all)) : "–" },
            { label: "Matches", value: all.matches.toLocaleString("en-US") },
            { label: "Players", value: all.players.toLocaleString("en-US") },
            { label: "Top 8s", value: numbers.top8s.toLocaleString("en-US") },
          ]
        }
      />
      <div className="max-w-3xl space-y-2 text-sm leading-6 text-fab-muted">
        {heroSentences(page).map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </div>

      {numbers && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="By format" note="All time">
            <FormatTable rows={formatsOf(numbers.allTime)} averages={communityNumbers.allTime} />
          </Panel>
          {recent.length > 0 && (
            <Panel title={`Last ${RECENT_DAYS} days`} note="Average: all heroes in this format">
              <FormatTable rows={recent} averages={communityNumbers.recent} />
            </Panel>
          )}
        </div>
      )}

      {matchups.map(({ format, list }) => (
        <Panel key={format} title={`${format} matchups`} note={`All time, from ${MIN_MATCHUP_MATCHES} matches on`}>
          <MatchupTable matchups={list} />
        </Panel>
      ))}

      <p className="text-sm leading-6 text-fab-muted">
        Playing {hero.name}?{" "}
        <Link href="/import" className={LINK}>
          Import your matches from GEM
        </Link>{" "}
        to see your own win rate and matchups. The{" "}
        <Link href="/matchups?scope=community" prefetch={false} className={LINK}>
          Matchup Matrix
        </Link>{" "}
        compares all heroes by format, event type and period.
      </p>

      <CountingNote />

      {related.length > 0 && (
        <Panel title={`More ${hero.classes.join(" and ")} heroes`}>
          <ul className="flex flex-wrap gap-2 p-3">
            {related.map((p) => (
              <li key={p.hero.name}>
                <Link
                  href={heroHref(p.hero.name)!}
                  prefetch={false}
                  className="inline-flex min-h-9 items-center gap-2 rounded-md border border-fab-border bg-fab-bg/60 px-2.5 py-1.5 text-xs font-semibold text-fab-text transition-colors hover:border-fab-gold/40 hover:text-fab-gold"
                >
                  <HeroImg name={p.hero.name} size="sm" />
                  {p.hero.name}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
