import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Shield } from "lucide-react";
import { CountingNote, LINK, PairTable, Panel, ShareTable } from "@/components/community/CommunityTables";
import { JsonLdScript } from "@/components/community/JsonLdScript";
import { PageHero } from "@/components/ui/PageHero";
import {
  FORMAT_PAGES,
  MIN_RATE_MATCHES,
  RECENT_DAYS,
  communityNumbers,
  formatSentences,
  largestMatchups,
  percent,
  recentHeroes,
} from "@/lib/community-numbers";
import { breadcrumbJsonLd, datasetJsonLd } from "@/lib/kg/json-ld";
import { sharePicture } from "@/lib/share-picture";

type Props = { params: Promise<{ format: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => FORMAT_PAGES.map(({ slug }) => ({ format: slug }));

const bySlug = (slug: string) => FORMAT_PAGES.find((f) => f.slug === slug);
const titleOf = (format: string) => `${format} Meta: Most Played Flesh and Blood Heroes`;
const descriptionOf = (format: string) => {
  const o = communityNumbers.recent[format];
  return `The ${format} meta of the last ${RECENT_DAYS} days: share and win rate of each hero in ${o.matches.toLocaleString("en-US")} Flesh and Blood matches by ${o.players} players, and the most played matchups.`;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = bySlug((await params).format);
  if (!page) return {};
  const { format, slug } = page;
  return {
    title: titleOf(format),
    description: descriptionOf(format),
    ...sharePicture(`/og/meta/${slug}.png`, `The most played ${format} heroes of the last ${RECENT_DAYS} days`),
  };
}

export default async function FormatMetaPage({ params }: Props) {
  const page = bySlug((await params).format);
  if (!page) notFound();
  const { format, slug } = page;
  const o = communityNumbers.recent[format];
  const heroes = recentHeroes(format).filter((h) => h.tally.matches >= MIN_RATE_MATCHES);

  return (
    <div className="space-y-5">
      <JsonLdScript
        data={[
          breadcrumbJsonLd([
            { name: "FaB Stats", url: "https://www.fabstats.net/" },
            { name: "Community Meta", url: "https://www.fabstats.net/meta" },
            { name: format, url: `https://www.fabstats.net/meta/${slug}` },
          ]),
          datasetJsonLd({
            name: titleOf(format),
            description: descriptionOf(format),
            path: `/meta/${slug}`,
            asOf: communityNumbers.asOf,
            since: communityNumbers.recentSince,
          }),
        ]}
      />
      <PageHero
        eyebrow={`Last ${RECENT_DAYS} days`}
        icon={<Shield className="h-4 w-4" />}
        title={`${format} meta`}
        metrics={[
          { label: "Matches", value: o.matches.toLocaleString("en-US") },
          { label: "Players", value: o.players.toLocaleString("en-US") },
          { label: "Events", value: o.events.toLocaleString("en-US") },
          { label: "Average win rate", value: percent(o.winRate) },
        ]}
      />
      <div className="max-w-3xl space-y-2 text-sm leading-6 text-fab-muted">
        {formatSentences(format).map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </div>
      <Panel title="Heroes by share" note={`Heroes with at least ${MIN_RATE_MATCHES} matches`}>
        <ShareTable rows={heroes} />
      </Panel>
      <Panel title="Most played matchups" note="All time, current heroes">
        <PairTable pairs={largestMatchups(format, 20)} />
      </Panel>
      <p className="text-sm leading-6 text-fab-muted">
        <Link href={`/meta?format=${encodeURIComponent(format)}`} prefetch={false} className={LINK}>
          Community Meta
        </Link>{" "}
        shows the same for the last 7 days and any other period, updated through the day.{" "}
        <Link href="/heroes" className={LINK}>
          All heroes
        </Link>{" "}
        lists every hero with its matchups.
      </p>
      <CountingNote />
    </div>
  );
}
