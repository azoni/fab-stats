import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "Shadow Strike: Flesh and Blood Memory Game",
  description: "Find all 8 matching ninja card pairs in a 4x4 memory grid. A new daily Flesh and Blood puzzle.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="shadowstrike">{children}</GameLayout>;
}
