"use client";

/**
 * "This week in the meta" — renders the newest PUBLISHED article from the
 * weekly meta-article pipeline inline on /meta. When the newest one is older
 * than that, it is shown as the latest article instead. The generator writes drafts
 * every Monday; a human publishes via the admin console. Renders nothing when
 * no published article exists, so the card is inert until one ships.
 *
 * Reads are cheap: equality filter (no composite index needed), client-side
 * sort, 30-minute localStorage cache.
 */
import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { Newspaper } from "lucide-react";
import { db } from "@/lib/firebase";
import { ArticleBlocks } from "@/components/articles/ArticleBlocks";
import type { ArticleRecord } from "@/types";

const CACHE_KEY = "fab_weekly_meta_article";
const CACHE_TTL = 30 * 60 * 1000;
/** One missed Monday is fine; after that an article isn't about this week. */
const THIS_WEEK_MS = 10 * 24 * 60 * 60 * 1000;

function isFromThisWeek(publishedAt: string): boolean {
  return Date.now() - Date.parse(publishedAt) < THIS_WEEK_MS;
}

async function getLatestPublishedArticle(): Promise<ArticleRecord | null> {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      const { article, ts } = JSON.parse(cached);
      if (Date.now() - ts < CACHE_TTL) return article;
    }
  } catch {}

  try {
    // No limit: a limited query without orderBy windows by DOC ID (title slugs,
    // alphabetical), which would eventually pin an old article forever. The
    // published set grows one per week and is cached 30 min, so a full fetch
    // stays cheap; add orderBy(publishedAt desc) + a composite index if it
    // ever gets heavy.
    const snap = await getDocs(
      query(collection(db, "articles"), where("status", "==", "published")),
    );
    const articles = snap.docs.map((d) => d.data() as ArticleRecord);
    articles.sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
    const article = articles[0] ?? null;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ article, ts: Date.now() }));
    } catch {}
    return article;
  } catch {
    return null;
  }
}

export function WeeklyMetaReport() {
  const [article, setArticle] = useState<ArticleRecord | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    getLatestPublishedArticle().then(setArticle).catch(() => {});
  }, []);

  if (!article) return null;

  const publishedAt = article.publishedAt || article.createdAt;
  const dateLabel = publishedAt.slice(0, 10);
  const thisWeek = isFromThisWeek(publishedAt);

  return (
    <div className="mt-8">
      <div className="mb-1 flex items-center gap-2">
        <Newspaper className="h-4 w-4 text-fab-muted" />
        <h2 className="text-sm font-semibold text-fab-text">{thisWeek ? "This week in the meta" : "Latest article"}</h2>
        <span className="text-[10px] text-fab-dim">{dateLabel}</span>
      </div>
      <div className="rounded-lg border border-fab-border bg-fab-surface/95 p-4">
        <h3 className="text-base font-bold text-fab-gold">{article.title}</h3>
        {!expanded ? (
          <>
            {article.excerpt && <p className="mt-1.5 text-sm text-fab-muted">{article.excerpt}</p>}
            <button
              onClick={() => setExpanded(true)}
              className="mt-2.5 text-xs font-semibold text-fab-gold hover:underline"
            >
              {thisWeek ? "Read the full report" : "Read the article"}
            </button>
          </>
        ) : (
          <>
            <div className="mt-3">
              <ArticleBlocks blocks={article.contentBlocks ?? []} />
            </div>
            <button
              onClick={() => setExpanded(false)}
              className="mt-3 text-xs font-semibold text-fab-muted transition-colors hover:text-fab-gold"
            >
              Collapse
            </button>
          </>
        )}
      </div>
    </div>
  );
}
