import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "FaB Connections: Daily Flesh and Blood Word Game",
  description: "Group 16 Flesh and Blood words into 4 hidden categories. A new puzzle every day.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="connections">{children}</GameLayout>;
}
