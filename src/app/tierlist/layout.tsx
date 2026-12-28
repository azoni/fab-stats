import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tier Lists",
  description: "Community tier lists of Flesh and Blood heroes and cards, or build and share your own.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
