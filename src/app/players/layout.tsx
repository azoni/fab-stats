import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Flesh and Blood Players",
  description: "Find Flesh and Blood players, their main heroes, coaching, decklists and socials.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
