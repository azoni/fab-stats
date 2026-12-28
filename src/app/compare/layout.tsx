import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Versus",
  description: "Compare two Flesh and Blood players side by side: record, heroes, formats and events.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
