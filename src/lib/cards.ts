import type { CardInfo } from "@/types";
import cardData from "./generated/card-data.json";
import { tcgplayerImage } from "./card-images";

// The playable-card pool comes from a build-time manifest
// (scripts/gen-card-manifests.ts) rather than the whole @flesh-and-blood/cards
// package — the package is a single 8.8 MB bundle. The manifest holds the same
// records the old module-eval filter produced (deduped by cardIdentifier, in
// package order); only the image URL is rebuilt here from its id so the file
// does not repeat the prefix 5,000 times. REGENERATE ON EVERY PACKAGE BUMP:
// npx tsx scripts/gen-card-manifests.ts

type CardManifestEntry = Omit<CardInfo, "imageUrl" | "imageUrlFallback"> & {
  tcg?: string;
};

// Card art is the TCGplayer scan. It used to be the fallback behind a community
// CDN (d2wlb52bya4y8z.cloudfront.net), which was deleted some time before
// 2026-12 — the host no longer resolves, so nothing may point at it. The few
// cards with no TCGplayer product get "" and draw as a name tile.
const cardPool: CardInfo[] = (cardData.cards as CardManifestEntry[]).map(({ tcg, ...rest }) => ({
  ...rest,
  imageUrl: tcgplayerImage(tcg),
}));

export const allCards: CardInfo[] = cardPool.sort(
  (a, b) => a.name.localeCompare(b.name) || (a.pitch ?? 0) - (b.pitch ?? 0)
);

const cardByIdMap = new Map<string, CardInfo>();
for (const c of allCards) cardByIdMap.set(c.cardIdentifier, c);

export function getCardById(cardIdentifier: string): CardInfo | undefined {
  return cardByIdMap.get(cardIdentifier);
}

export function searchCards(query: string): CardInfo[] {
  const lower = query.toLowerCase();
  return allCards.filter(
    (c) =>
      c.name.toLowerCase().includes(lower) ||
      c.classes.some((cls) => cls.toLowerCase().includes(lower)) ||
      c.types.some((t) => t.toLowerCase().includes(lower))
  );
}
