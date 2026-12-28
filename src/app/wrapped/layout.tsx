import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Season Wrapped",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
