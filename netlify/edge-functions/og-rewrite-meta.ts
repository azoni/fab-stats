interface HeroAgg {
  hero: string;
  matches: number;
  wins: number;
  players: number;
}

interface MetaData {
  totalPlayers: number;
  totalMatches: number;
  totalHeroes: number;
  mostPlayed: HeroAgg | null;
  bestWinRate: HeroAgg | null;
}

/**
 * One-doc read of community/_meta_summary, which community-aggregator
 * publishes from the whole guest-visible leaderboard. Without it the tags stay general.
 */
async function fetchMetaData(): Promise<MetaData | null> {
  const projectId = Deno.env.get("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  const apiKey = Deno.env.get("NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!projectId || !apiKey) return null;
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/community/_meta_summary?key=${apiKey}`,
  );
  if (!res.ok) return null;
  const f = (await res.json())?.fields;
  if (!f) return null;
  // deno-lint-ignore no-explicit-any
  const num = (v: any) => Number(v?.integerValue ?? v?.doubleValue ?? 0);
  // deno-lint-ignore no-explicit-any
  const agg = (v: any): HeroAgg | null => {
    const m = v?.mapValue?.fields;
    if (!m?.hero?.stringValue) return null;
    return { hero: m.hero.stringValue, matches: num(m.matches), wins: num(m.wins), players: num(m.players) };
  };
  const totalPlayers = num(f.totalPlayers);
  if (!totalPlayers) return null;
  return {
    totalPlayers,
    totalMatches: num(f.totalMatches),
    totalHeroes: num(f.totalHeroes),
    mostPlayed: agg(f.mostPlayed),
    bestWinRate: agg(f.bestWinRate),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default async function handler(
  _request: Request,
  context: { next: () => Promise<Response> }
) {
  // Start the data read in parallel with the origin fetch instead of after it —
  // it used to add its full latency to every /meta TTFB.
  const metaPromise = fetchMetaData().catch(() => null);

  let response: Response;
  try {
    response = await context.next();
  } catch {
    return new Response("Internal Server Error", { status: 500 });
  }

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("text/html")) {
    return response;
  }

  let html: string;
  try {
    html = await response.text();
  } catch {
    return response;
  }

  try {
  const meta = await metaPromise;

  const title = "Community Meta | FaB Stats";

  let descParts: string[] = [];
  if (meta) {
    descParts.push(`${meta.totalPlayers} players · ${meta.totalMatches.toLocaleString()} matches · ${meta.totalHeroes} heroes`);
    if (meta.mostPlayed) {
      const share = meta.totalMatches > 0 ? ((meta.mostPlayed.matches / meta.totalMatches) * 100).toFixed(1) : "0";
      descParts.push(`Most played: ${meta.mostPlayed.hero} (${share}% of matches)`);
    }
    if (meta.bestWinRate && meta.bestWinRate.matches > 0) {
      const wr = ((meta.bestWinRate.wins / meta.bestWinRate.matches) * 100).toFixed(1);
      descParts.push(`Top win rate: ${meta.bestWinRate.hero} (${wr}%)`);
    }
  } else {
    descParts.push("Hero usage and performance across the FaB Stats community.");
  }

  const desc = escapeHtml(descParts.join(" · "));
  const escapedTitle = escapeHtml(title);

  const ogImageUrl = `https://www.fabstats.net/og/meta.png`;

  // Replace OG meta tags
  html = html.replace(
    /(<meta\s+property="og:title"\s+content=")([^"]*?)(")/,
    `$1${escapedTitle}$3`
  );
  html = html.replace(
    /(<meta\s+property="og:description"\s+content=")([^"]*?)(")/,
    `$1${desc}$3`
  );
  html = html.replace(
    /(<meta\s+name="twitter:title"\s+content=")([^"]*?)(")/,
    `$1${escapedTitle}$3`
  );
  html = html.replace(
    /(<meta\s+name="twitter:description"\s+content=")([^"]*?)(")/,
    `$1${desc}$3`
  );
  html = html.replace(
    /(<title>)([^<]*?)(<\/title>)/,
    `$1${escapedTitle}$3`
  );

  // Replace OG image
  html = html.replace(
    /(<meta\s+property="og:image"\s+content=")([^"]*?)(")/,
    `$1${ogImageUrl}$3`
  );
  html = html.replace(
    /(<meta\s+name="twitter:image"\s+content=")([^"]*?)(")/,
    `$1${ogImageUrl}$3`
  );

  // Add OG image dimensions if not present
  if (!html.includes('og:image:width')) {
    html = html.replace(
      /(<meta\s+property="og:image"\s+content="[^"]*?"[^>]*>)/,
      `$1\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`
    );
  }

  // Set canonical URL
  html = html.replace(
    /(<meta\s+property="og:url"\s+content=")([^"]*?)(")/,
    `$1https://www.fabstats.net/meta$3`
  );

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");

  return new Response(html, {
    status: response.status,
    headers,
  });
  } catch (e) {
    console.error("og-rewrite-meta edge function error:", e);
    return context.next();
  }
}

export const config = {
  path: "/meta",
};
