import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "FaBdoku: Daily Flesh and Blood Grid Puzzle",
  description:
    "Fill the 3x3 grid with Flesh and Blood heroes or cards that match both their row and their column. A new puzzle every day, free and without an account.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="fabdoku">{children}</GameLayout>;
}
