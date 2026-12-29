import type { Metadata } from "next";
import { LINK_PICTURE } from "@/components/wrapped/pictures";
import { sharePicture } from "@/lib/share-picture";
import { getWrappedSeason } from "@/lib/wrapped";

const season = getWrappedSeason();

export const metadata: Metadata = {
  title: season ? `Flesh and Blood Wrapped ${season}: Your Year in a Booster Pack` : "Flesh and Blood Wrapped: Your Year in a Booster Pack",
  description:
    "Tear open your year in Flesh and Blood: cards about your record, main hero, best streak and rival, and a cold foil with your name on it to share. Free, from your GEM match history.",
  ...sharePicture(LINK_PICTURE, "A booster pack that says 2026 Wrapped, and the foil card from it"),
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
