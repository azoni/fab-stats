import Link from "next/link";
import { LINK, Panel, ShareTable } from "@/components/community/CommunityTables";
import { FORMAT_PAGES, RECENT_DAYS, formatSentences, recentHeroes } from "@/lib/community-numbers";
import { MetaPageContent } from "./MetaPageContent";

export default function MetaPage() {
  return (
    <div className="space-y-8">
      <MetaPageContent />
      <section className="space-y-4">
        <h2 className="text-lg font-bold tracking-tight text-fab-text">The last {RECENT_DAYS} days by format</h2>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {FORMAT_PAGES.map(({ slug, format }) => (
            <Panel key={slug} title={format} note="Most played heroes">
              <div className="space-y-2 border-b border-fab-border/60 px-3 py-3 text-sm leading-6 text-fab-muted">
                {formatSentences(format).map((sentence) => (
                  <p key={sentence}>{sentence}</p>
                ))}
              </div>
              <ShareTable rows={recentHeroes(format).slice(0, 10)} />
              <p className="border-t border-fab-border/40 px-3 py-2.5 text-sm">
                <Link href={`/meta/${slug}`} className={LINK}>
                  All {format} heroes and matchups
                </Link>
              </p>
            </Panel>
          ))}
        </div>
      </section>
    </div>
  );
}
