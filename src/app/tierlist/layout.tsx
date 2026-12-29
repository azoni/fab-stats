import type { Metadata } from "next";
import { PageWithText } from "@/components/layout/PageWithText";

export const metadata: Metadata = {
  title: "Flesh and Blood Tier List Maker",
  description: "Community tier lists of Flesh and Blood heroes and cards, or build and share your own.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <PageWithText page={children} title="About the Tier List Maker">
      <p>
        Build a tier list of Flesh and Blood heroes or cards: search for them, sort them into tiers, and share the list
        with a link or as a picture. Community tier lists are open to everybody; you need a free account to save your
        own.
      </p>
    </PageWithText>
  );
}
