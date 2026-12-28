import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Community Meta",
  description: "Which Flesh and Blood heroes players bring and how often they win, by format, event type and period, counted from real match logs.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
