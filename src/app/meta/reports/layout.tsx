import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Weekly Meta Reports",
  description: "How the Flesh and Blood meta moved this week and this month: most played heroes, best win rates, biggest changes.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
