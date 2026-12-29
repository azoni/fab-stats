import type { Metadata } from "next";
import { getWrappedSeason } from "@/lib/wrapped";

const season = getWrappedSeason();

export const metadata: Metadata = {
  title: season ? `Flesh and Blood Wrapped ${season}: Your Year in Review` : "Flesh and Blood Wrapped: Your Year in Review",
  description:
    "Your year in Flesh and Blood from your GEM match history: record, main hero, best streak, rival and Top 8s, with a picture to share. Free.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
