import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "FaB Crossword: Daily Flesh and Blood Puzzle",
  description:
    "A daily crossword about the heroes, keywords, sets and lore of Flesh and Blood. Free and without an account.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="crossword">{children}</GameLayout>;
}
