import type { Metadata } from "next";
import Link from "next/link";
import { Shield } from "lucide-react";
import { CountingNote, HeroTable, LINK, Panel } from "@/components/community/CommunityTables";
import { JsonLdScript } from "@/components/community/JsonLdScript";
import { PageHero } from "@/components/ui/PageHero";
import { communityNumbers, heroPages, longDate, percent, type HeroPage } from "@/lib/community-numbers";
import { breadcrumbJsonLd, datasetJsonLd } from "@/lib/kg/json-ld";

const all = communityNumbers.allTime.all;
const TITLE = "Flesh and Blood Hero Win Rates and Matchups";
const DESCRIPTION = `Win rates, formats and matchups of ${all.heroes} Flesh and Blood heroes, counted from ${all.matches.toLocaleString("en-US")} matches that players logged on FaB Stats.`;

export const metadata: Metadata = { title: TITLE, description: DESCRIPTION };

const rows = (pages: HeroPage[]) =>
  pages.map(({ hero, numbers }) => ({
    name: hero.name,
    all: numbers?.allTime.all,
    recent: numbers?.recent.all,
  }));
const played = heroPages.filter((p) => p.numbers);

export default function HeroesPage() {
  return (
    <div className="space-y-5">
      <JsonLdScript
        data={[
          breadcrumbJsonLd([
            { name: "FaB Stats", url: "https://www.fabstats.net/" },
            { name: "Heroes", url: "https://www.fabstats.net/heroes" },
          ]),
          datasetJsonLd({ name: TITLE, description: DESCRIPTION, path: "/heroes", asOf: communityNumbers.asOf }),
        ]}
      />
      <PageHero
        eyebrow="Community data"
        icon={<Shield className="h-4 w-4" />}
        title="Flesh and Blood heroes"
        metrics={[
          { label: "Matches", value: all.matches.toLocaleString("en-US") },
          { label: "Players", value: all.players.toLocaleString("en-US") },
          { label: "Heroes", value: all.heroes },
          { label: "Average win rate", value: percent(all.winRate) },
        ]}
      />
      <p className="max-w-3xl text-sm leading-6 text-fab-muted">
        How often each hero is played and wins, as of {longDate(communityNumbers.asOf)}. Open a hero for its formats and
        matchups, or see the{" "}
        <Link href="/meta/classic-constructed" className={LINK}>
          Classic Constructed
        </Link>{" "}
        and{" "}
        <Link href="/meta/silver-age" className={LINK}>
          Silver Age
        </Link>{" "}
        meta of the last 90 days.
      </p>
      <Panel title="Adult heroes" note="All formats, most played first">
        <HeroTable rows={rows(played.filter((p) => !p.hero.young))} />
      </Panel>
      <Panel title="Young heroes" note="All formats, most played first">
        <HeroTable rows={rows(played.filter((p) => p.hero.young))} />
      </Panel>
      <CountingNote />
    </div>
  );
}
