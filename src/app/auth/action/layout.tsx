import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your Account",
  description: "Set a new password or confirm your email address.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
