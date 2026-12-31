/**
 * A player's own link to their Wrapped foil, `/wrapped/<username>-<code>`: what is kept of the card,
 * and what chats and posts say about it. `netlify/functions/wrapped-link.mts` keeps the links,
 * `pack/link.ts` makes them.
 */
import { RESULT_LABEL, type BigFinish, type Result } from "./big-finishes";
import type { Rarity, WrappedCard } from "./wrapped-cards";

/** The picture that comes with a link, in pixels: apps show this shape whole. */
export const LINK_PICTURE_SIZE = { w: 1200, h: 630 };

/** The year card, and nothing that isn't printed on it */
export interface SharedFoil {
  year: string;
  name: string;
  /** What kind of player it is */
  type: string;
  /** Whose portrait it is */
  hero?: string;
  columns: { value: string; label: string }[];
  flavor: string;
  rarity?: Rarity;
  honor?: Pick<BigFinish, "result" | "eventType" | "event">;
}

/** What the server says about a link */
export interface SharedLink {
  foil: SharedFoil;
  title: string;
  description: string;
  /** What the page behind the link says next to the foil */
  invitation: string;
  /** The picture for that page: the one for chats, at a third of its bytes */
  picture: string;
}

export const isLinkId = (id: string) => /^[a-z0-9_-]{3,20}-[a-z0-9]{6}$/.test(id);
/** Whose link it is */
export const usernameOf = (id: string) => id.slice(0, -7);

/** Which link a request to wrapped-link.mts is about, and whether it wants the picture. The picture
 *  has an address of its own, and behind a redirect a function sees the address the browser asked
 *  for: the id isn't in the query then. */
export function askedFor({ pathname, searchParams }: URL): { id: string | null; picture: boolean } {
  const id = /^\/og\/wrapped\/([^/]+)\.jpg$/.exec(pathname)?.[1];
  return id ? { id, picture: true } : { id: searchParams.get("id"), picture: false };
}

export function toSharedFoil(year: string, card: WrappedCard): SharedFoil {
  const { name, type = "", hero, columns = [], flavor = "", rarity, honor } = card;
  return {
    year,
    name,
    type,
    hero,
    columns,
    flavor,
    rarity,
    honor: honor && { result: honor.result, eventType: honor.eventType, event: honor.event },
  };
}

/** The card again, for drawing it */
export const toYearCard = ({ year, honor, ...foil }: SharedFoil): WrappedCard => ({
  ...foil,
  id: "year",
  number: year,
  honor: honor as BigFinish | undefined,
});

// ── What a browser sends can be anything ──

const RARITIES: Rarity[] = ["Rare", "Super Rare", "Majestic", "Legendary", "Fabled"];

/** Letters and numbers, with what stands between them on a card */
const words = (value: unknown, longest: number) =>
  typeof value === "string" && value.length <= longest && /^[\p{L}\p{M}\d ,.'’%&()–-]+$/u.test(value) ? value : null;

/** The foil without its name, or null if it isn't one. Its parts are always in the same order. */
export function cleanFoil(raw: unknown): SharedFoil | null {
  if (typeof raw !== "object" || raw === null) return null;
  const given = raw as Record<keyof SharedFoil, unknown>;
  const [year, type, flavor] = [String(given.year), words(given.type, 60), words(given.flavor, 90)];
  if (!/^20\d\d$/.test(year) || !type || !flavor) return null;
  if (!Array.isArray(given.columns) || given.columns.length !== 3) return null;
  const columns = given.columns.map((column) => ({ value: String(column?.value), label: String(column?.label) }));
  if (!columns.every((c) => /^\d[\d,]{0,7}%?$/.test(c.value) && /^[A-Z][a-z]{2,9}$/.test(c.label))) return null;

  const foil: SharedFoil = { year, name: "", type, columns, flavor };
  // It isn't printed, only its portrait is
  if (typeof given.hero === "string" && given.hero.length <= 60) foil.hero = given.hero;
  const rarity = RARITIES.find((r) => r === given.rarity);
  if (rarity) foil.rarity = rarity;
  if (given.honor) {
    const honor = given.honor as Record<string, unknown>;
    const [eventType, event] = [words(honor.eventType, 40), words(honor.event, 60)];
    if (!eventType || !event || !Object.hasOwn(RESULT_LABEL, String(honor.result))) return null;
    foil.honor = { result: honor.result as Result, eventType, event };
  }
  return foil;
}

/** How large a JPEG is. Null: it isn't one. */
export function jpegSize(bytes: Uint8Array): { w: number; h: number } | null {
  const two = (at: number) => (bytes[at] << 8) | bytes[at + 1];
  if (two(0) !== 0xffd8) return null;
  // From one segment to the next, up to the one that describes the picture
  for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff; at += 2 + two(at + 2)) {
    const kind = bytes[at + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return { w: two(at + 7), h: two(at + 5) };
  }
  return null;
}

// ── In a chat ──

export const foilTitle = ({ name, year }: Pick<SharedFoil, "name" | "year">) => `${name}'s ${year} in Flesh and Blood`;

export function foilDescription({ type, columns, flavor, honor }: SharedFoil): string {
  const numbers = columns.map(({ value, label }) => `${value} ${label.toLowerCase()}`).join(", ");
  return `${honor ? `${flavor}. ` : ""}${type}: ${numbers}. What's in your pack?`;
}

export const pagePicture = (id: string) =>
  `/.netlify/images?url=%2Fog%2Fwrapped%2F${id}.jpg&w=${LINK_PICTURE_SIZE.w}&q=60&fm=webp`;

export const foilInvitation = ({ name }: Pick<SharedFoil, "name">) =>
  `This cold foil was the last card in ${name}'s booster pack. What's in yours?`;

// ── How often links are opened ──

/** One number per day, for all links together. The admin's page shows them. */
export const LINK_VISITS = "analytics/wrappedLinkVisits";

/** The day a visit counts for, in Pacific time: in UTC the next one begins in the middle of an American
 *  afternoon. "sv-SE" writes it like 2026-12-31. */
export const visitDay = (when: Date) => when.toLocaleDateString("sv-SE", { timeZone: "America/Los_Angeles" });
