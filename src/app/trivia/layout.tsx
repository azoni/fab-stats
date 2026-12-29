import type { Metadata } from "next";
import { GameLayout } from "@/components/games/GameLayout";

export const metadata: Metadata = {
  title: "FaB Trivia: Daily Flesh and Blood Quiz",
  description: "Five Flesh and Blood questions a day about lore, mechanics, cards, history and tournaments.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <GameLayout slug="trivia">{children}</GameLayout>;
}
