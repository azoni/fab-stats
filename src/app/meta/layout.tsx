import type { Metadata } from "next";

export const metadata: Metadata = {
  // A plain title here would drop the site name from the pages below.
  title: { default: "Flesh and Blood Meta: Most Played Heroes and Win Rates", template: "%s | FaB Stats" },
  description: "Which Flesh and Blood heroes players bring and how often they win, by format, event type and period, counted from real match logs.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
