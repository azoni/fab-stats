import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "Matchup Mania: Which Flesh and Blood Hero Wins More?",
  description: "Pick the Flesh and Blood hero with the higher community win rate. Ten rounds, a new puzzle every day.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="matchupmania">{children}</GameLayout>;
}
