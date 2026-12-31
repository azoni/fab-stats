import type { Metadata } from "next";
import Link from "next/link";
import { PageWithText } from "@/components/layout/PageWithText";

export const metadata: Metadata = {
  title: "Import Flesh and Blood Matches from GEM",
  description:
    "Import your Flesh and Blood match history from GEM in one click with the browser extension or the bookmarklet, or add matches by hand.",
};

const LINK = "font-semibold text-fab-gold transition-colors hover:text-fab-gold-light";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <PageWithText page={children} title="How the import works">
      <p>
        GEM (Game Event Manager) is the official tournament system of Flesh and Blood. It lists your matches, but shows
        no win rates or matchups. The free FaB Stats extension for Chrome, Edge, Brave, Opera and Firefox reads your
        match history there and opens it here, where you check it and save it. From version 2.6 on, it can also bring in
        new matches by itself when you open FaB Stats.
      </p>
      <p>
        On a phone, or without an extension, the{" "}
        <Link href="/bookmarklet" className={LINK}>
          Quick Sync bookmarklet
        </Link>{" "}
        does the same. You can also paste your GEM history, upload a file, or add matches by hand. Matches you already
        saved are skipped, so you can import as often as you like.
      </p>
    </PageWithText>
  );
}
