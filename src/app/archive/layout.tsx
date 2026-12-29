import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Flesh and Blood Event Archive: Top 8 Results",
  description:
    "Top 8 results from official Flesh and Blood major-event coverage: heroes, players and decklists from Pro Tours, Callings, Nationals and more.",
};

export default function ArchiveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
