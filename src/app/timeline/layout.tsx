import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "FaB Timeline: Flesh and Blood History Game",
  description: "Put five moments of Flesh and Blood history in the right order. A new puzzle every day.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="timeline">{children}</GameLayout>;
}
