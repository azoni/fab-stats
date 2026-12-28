import type { Metadata } from "next";

export const metadata: Metadata = {
  // A plain title here would drop the site name from the pages below.
  title: { default: "Opponents", template: "%s | FaB Stats" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
