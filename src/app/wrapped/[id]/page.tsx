import type { Metadata } from "next";
import { LINK_PICTURE } from "@/components/wrapped/pictures";
import ranks from "@/lib/generated/wrapped-ranks.json";
import { sharePicture } from "@/lib/share-picture";
import { getWrappedSeason } from "@/lib/wrapped";
import { SharedFoilPage } from "./SharedFoilPage";

/** One page for the links of all players. `og-rewrite-wrapped.ts` puts the player into it. */
export async function generateStaticParams() {
  return [{ id: "_" }];
}

export const metadata: Metadata = {
  title: "A Foil From a Year in Flesh and Blood",
  description: "Every player's year in Flesh and Blood is in a booster pack. Open yours on FaB Stats.",
  // For those who got the link, not for search engines
  robots: { index: false },
  alternates: { canonical: "https://www.fabstats.net/wrapped" },
  ...sharePicture(LINK_PICTURE, "A booster pack that says 2026 Wrapped, and the foil card from it"),
};

export default function Page() {
  return <SharedFoilPage season={getWrappedSeason()} players={ranks.players} />;
}
