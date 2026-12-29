import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "Hero Guesser: Daily Flesh and Blood Puzzle",
  description:
    "Guess the Flesh and Blood hero of the day in 6 tries, with clues about class, talent, life and intellect.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="heroguesser">{children}</GameLayout>;
}
