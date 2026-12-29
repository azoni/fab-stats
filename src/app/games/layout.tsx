import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Daily Flesh and Blood Games and Puzzles",
  description:
    "Free daily games for Flesh and Blood players: FaBdoku, Crossword, Hero Guesser, Matchup Mania, Connections, Timeline, Trivia and Shadow Strike. New puzzles every day.",
};

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
