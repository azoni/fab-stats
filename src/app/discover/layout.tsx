import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Discover",
  description: "Players, stores, teams, leagues and tier lists from the Flesh and Blood community.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
