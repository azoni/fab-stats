import type { Metadata } from "next";
import { sharePicture } from "@/lib/share-picture";

export const metadata: Metadata = {
  // A plain title here would drop the site name from the pages below.
  title: { default: "Flesh and Blood Meta: Most Played Heroes and Win Rates", template: "%s | FaB Stats" },
  description: "Which Flesh and Blood heroes players bring and how often they win, by format, event type and period, counted from real match logs.",
  ...sharePicture("/og/meta.png", "The most played Flesh and Blood heroes of the last 90 days"),
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
