import type { HeroInfo, CardInfo } from "@/types";
import { allHeroes } from "@/lib/heroes";
import { allCards } from "@/lib/cards";
import { FROZEN_HEROES, FROZEN_CARD_IDS } from "./frozen-pool-data";
import { FROZEN_HEROES_V4, FROZEN_CARD_IDS_V4 } from "./frozen-pool-data-v4";
import { V5_HERO_FORMATS, V5_ADDED_CARD_IDS } from "./frozen-pool-data-v5";

// The four seeded daily games (FaBdoku hero + card, HeroGuesser, BruteBrawl) choose their
// answer by indexing into a pool built from the card list. That makes the pool's SIZE and
// ORDER hidden inputs to the daily seed: whenever the @flesh-and-blood/cards package adds a
// set, every historical answer silently remaps — the exact stability invariant guarded for
// the FaBdoku seeded hash. So those games read their pool from HERE instead of the live
// `allHeroes` / `allCards`, and the pool is chosen BY DATE:
//
//   dates <  POOL_V4_CUTOVER → the v3 snapshot (package 3.6.232 era)
//   dates >= POOL_V4_CUTOVER → the v4 snapshot (package 4.0.62 era, new sets included)
//   dates >= POOL_V5_CUTOVER → v4 plus the changes in frozen-pool-data-v5.ts (package 7.3.28:
//                              Usurp the Shadow Throne, Mastery Pack: Assassin, …)
//
// Snapshots pin membership + order and hero `legalFormats`; every other field (images, new
// sets for search/import) stays live. When a bump corrects a live field a puzzle category
// reads, the old value is pinned in PRE_V5_CARD_FIELDS. Refreshing pools = generate the NEW
// era's changes (scripts/gen-frozen-pool-v5.ts), add an era here with a FUTURE cutover date,
// and prove pre-cutover stability with scripts/verify-frozen-pool.ts. Never edit an existing
// snapshot.

/** First UTC date whose daily puzzles draw from the v4 (4.0.62) pool. */
export const POOL_V4_CUTOVER = "2026-08-15";

/** First UTC date whose daily puzzles draw from the v5 (7.3.28) pool. */
export const POOL_V5_CUTOVER = "2026-12-21";

/** Card data the package corrected after the v3/v4 puzzles were played. Those eras keep
 *  the value their answers were built from; v5 onward uses the corrected one. */
const PRE_V5_CARD_FIELDS: Record<string, Partial<CardInfo>> = {
  // Listed with no cost until 7.x made it 0, which put it in every "Cost 0" cell.
  "nights-embrace-blue": { cost: undefined },
};

const heroByName = new Map(allHeroes.map((h) => [h.name, h]));
const cardById = new Map(allCards.map((c) => [c.cardIdentifier, c]));

function buildHeroes(list: { name: string; legalFormats: string[] }[]): HeroInfo[] {
  return list
    .map((f) => {
      const live = heroByName.get(f.name);
      return live ? { ...live, legalFormats: f.legalFormats } : null;
    })
    .filter((h): h is HeroInfo => h !== null);
}

function buildCards(ids: string[], pinned: Record<string, Partial<CardInfo>> = {}): CardInfo[] {
  return ids
    .map((id) => {
      const live = cardById.get(id);
      return live && pinned[id] ? { ...live, ...pinned[id] } : live;
    })
    .filter((c): c is CardInfo => c !== undefined);
}

/** v3-era pools (kept under their original names — pre-cutover history). */
export const frozenHeroes: HeroInfo[] = buildHeroes(FROZEN_HEROES);
export const frozenCards: CardInfo[] = buildCards(FROZEN_CARD_IDS, PRE_V5_CARD_FIELDS);

const frozenHeroesV4: HeroInfo[] = buildHeroes(FROZEN_HEROES_V4);
const frozenCardsV4: CardInfo[] = buildCards(FROZEN_CARD_IDS_V4, PRE_V5_CARD_FIELDS);

const FROZEN_HEROES_V5 = FROZEN_HEROES_V4.map((h) => ({
  name: h.name,
  legalFormats: V5_HERO_FORMATS[h.name] ?? h.legalFormats,
}));
const FROZEN_CARD_IDS_V5 = [...FROZEN_CARD_IDS_V4, ...V5_ADDED_CARD_IDS];
const frozenHeroesV5: HeroInfo[] = buildHeroes(FROZEN_HEROES_V5);
const frozenCardsV5: CardInfo[] = buildCards(FROZEN_CARD_IDS_V5);

/** The hero pool for a given puzzle date (ISO YYYY-MM-DD, UTC). */
export function frozenHeroesFor(dateStr: string): HeroInfo[] {
  if (dateStr >= POOL_V5_CUTOVER) return frozenHeroesV5;
  return dateStr >= POOL_V4_CUTOVER ? frozenHeroesV4 : frozenHeroes;
}

/** The card pool for a given puzzle date (ISO YYYY-MM-DD, UTC). */
export function frozenCardsFor(dateStr: string): CardInfo[] {
  if (dateStr >= POOL_V5_CUTOVER) return frozenCardsV5;
  return dateStr >= POOL_V4_CUTOVER ? frozenCardsV4 : frozenCards;
}

/** Eras that rebuilt shorter than their snapshot. An entry that no longer resolves
 *  against the live package shrinks the pool and remaps every answer in its era. */
export function shortPools(): string[] {
  return (
    [
      ["v3", frozenHeroes, FROZEN_HEROES, frozenCards, FROZEN_CARD_IDS],
      ["v4", frozenHeroesV4, FROZEN_HEROES_V4, frozenCardsV4, FROZEN_CARD_IDS_V4],
      ["v5", frozenHeroesV5, FROZEN_HEROES_V5, frozenCardsV5, FROZEN_CARD_IDS_V5],
    ] as const
  )
    .filter(([, heroes, heroList, cards, cardList]) => heroes.length !== heroList.length || cards.length !== cardList.length)
    .map(
      ([era, heroes, heroList, cards, cardList]) =>
        `${era} pool rebuilt short: heroes ${heroes.length}/${heroList.length}, cards ${cards.length}/${cardList.length}`,
    );
}

// Loud in dev; scripts/verify-frozen-pool.ts enforces it hard.
if (process.env.NODE_ENV !== "production") {
  for (const msg of shortPools()) console.error(`[frozen-pool] ${msg} — puzzles are remapping!`);
}
