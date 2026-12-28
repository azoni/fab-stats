import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quick Sync Bookmarklet",
  description: "Import your match history from GEM with a bookmark, in any browser and without an extension.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
