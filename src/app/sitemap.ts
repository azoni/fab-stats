import type { MetadataRoute } from "next";
import { FORMAT_PAGES, MIN_HERO_MATCHES, communityNumbers, heroMatches, heroPages } from "@/lib/community-numbers";
import { GAMES } from "@/lib/games";
import { heroHref } from "@/lib/heroes";

export const dynamic = "force-static";

/** The public pages with something to read. Written anew with every build. */
const PAGES = [
  "",
  "/leaderboard",
  "/meta/reports",
  "/meta/snapshot",
  "/meta/hot-takes",
  "/players",
  "/discover",
  "/stores",
  "/teams",
  "/leagues",
  "/tierlist",
  "/games",
  "/achievements",
  "/wrapped",
  "/archive",
  "/search",
  "/import",
  "/bookmarklet",
  "/docs",
  "/changelog",
  "/support",
  "/privacy",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string) => ({ url: `https://www.fabstats.net${path}` });
  // Their numbers change with communityNumbers. For the others there is no honest date
  const counted = (path: string) => ({ ...page(path), lastModified: communityNumbers.asOf });
  return [
    ...PAGES.map(page),
    ...GAMES.filter((g) => !g.hidden && !g.href.includes("?")).map((g) => page(g.href)),
    ...["/meta", "/matchups", "/heroes"].map(counted),
    ...FORMAT_PAGES.map((f) => counted(`/meta/${f.slug}`)),
    ...heroPages.filter((p) => heroMatches(p) >= MIN_HERO_MATCHES).map((p) => counted(heroHref(p.hero.name)!)),
  ];
}
