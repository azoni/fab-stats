import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Flesh and Blood Leaderboards",
  description:
    "How Flesh and Blood players rank by rating, win rate, streaks, event wins, Top 8s, hero variety and more, from the matches they logged on FaB Stats.",
};

export default function LeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
