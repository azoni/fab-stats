/** Finds the paintings, portraits and colors of a pack, and draws its parts with them. */
import { getHeroByName, getHeroPortraitUrl, resolveHeroName } from "@/lib/heroes";
import { cdnImageUrl } from "@/lib/image-cdn";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import type { WrappedCard } from "@/lib/wrapped-cards";
import { canvas, drawArt, type Art, type Fonts, type Image } from "./canvas";
import { drawCard, type CardFace } from "./draw-card";
import { drawBack, drawPack } from "./draw-pack";
import type { CardAssets, Side, WrapperAssets } from "./view";

export interface Pack {
  year: string;
  playerName?: string;
  cards: WrappedCard[];
}

interface Painting {
  file: string;
  /** The part that shows, 0 to 1 from the left and from the top */
  x: number;
  y: number;
  zoom?: number;
  tint: string;
}

/** For a hero without any picture, and for a player whose heroes aren't known */
const KEY_ART: Painting = { file: "monarch-key-art", x: 0.5, y: 0.35, tint: "#7a5a1a" };

const PAINTINGS: Partial<Record<WrappedCard["id"], Painting>> = {
  grind: { file: "wtr-key-art-v1", x: 0.62, y: 0.4, tint: "#7a4a1a" },
  bench: { file: "lore-aria-matte", x: 0.4, y: 0.5, tint: "#245a4a" },
  calendar: { file: "tales-of-aria-key-art", x: 0.62, y: 0.45, tint: "#4a5a24" },
  streak: { file: "lore-volcor-matte", x: 0.28, y: 0.5, tint: "#a03a14" },
  rival: { file: "hunted-key-art", x: 0.66, y: 0.36, zoom: 1.22, tint: "#7a1414" },
  home: { file: "lore-solana-matte", x: 0.55, y: 0.5, tint: "#2c4a7a" },
  cut: KEY_ART,
};

const CLASS_TINT: Record<string, string> = {
  Adjudicator: "#6a6a7a",
  Assassin: "#4a2a6a",
  Bard: "#7a2f6a",
  Brute: "#7a3a1c",
  Guardian: "#7a6230",
  Illusionist: "#6a5aa0",
  Mechanologist: "#9a6a2a",
  Merchant: "#7a5a1a",
  Necromancer: "#2a6a6a",
  Ninja: "#8f2f3a",
  Pirate: "#1f5a70",
  Ranger: "#2f6a3a",
  Runeblade: "#5a2a6a",
  Shapeshifter: "#3a6a5a",
  Thief: "#3f3f5e",
  Warrior: "#8a2a22",
  Wizard: "#2a4a9a",
};

const images = new Map<string, Promise<Image>>();
const NOT_THERE = new Error("The server has no such picture");

/** Unpacked beside everything else. An <img> would be unpacked in the middle of a drawing, and
 *  the pack stands still that long. */
async function loadBitmap(src: string, priority: RequestPriority): Promise<Image> {
  const response = await fetch(src, { priority });
  if (response.status === 404) throw NOT_THERE;
  if (!response.ok) throw new Error(`No image: ${src}`);
  return createImageBitmap(await response.blob());
}

const loadElement = (src: string) =>
  new Promise<Image>((resolve, reject) => {
    const img = document.createElement("img");
    // A picture whose server doesn't allow it on a canvas fails here, and not when it's used
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No image: ${src}`));
    img.src = src;
  });

function loadImage(src: string): Promise<Image> {
  let image = images.get(src);
  if (!image) {
    // The first one is what the wrapper waits for. The others mustn't slow it down.
    image = loadBitmap(src, images.size ? "low" : "high").catch((error) => {
      if (error === NOT_THERE) throw error;
      return loadElement(src);
    });
    // After any other failure it's worth another try
    image.catch((error) => error !== NOT_THERE && images.delete(src));
    images.set(src, image);
  }
  return image;
}

/** They take a lot of memory. Whoever needs one again finds it in the browser's cache. */
export const forgetPaintings = () => images.clear();

/** Null if it doesn't load: then the card has no painting, but everything else. */
async function paint({ file, x, y, zoom }: Painting, scale: number): Promise<Art | null> {
  const src = buildOptimizedImageUrl(`/backgrounds/fab-official/${file}.webp`, scale < 1 ? 1200 : 1600, 72);
  return loadImage(src).then(
    (image) => ({ image, x, y, zoom }),
    () => null,
  );
}

const findHero = (name: string | undefined) => (name ? getHeroByName(resolveHeroName(name) || name) : undefined);

const loadRemote = (url: string | null) =>
  url ? loadImage(cdnImageUrl(url, { w: 900, q: 80 })) : Promise.reject(NOT_THERE);

/** The painting on the hero's own card, without the frame and the text */
async function paintingOnCard(url: string): Promise<Image> {
  const card = await loadRemote(url);
  const [c, ctx] = canvas(card.width * 0.74, card.height * 0.43);
  ctx.drawImage(card, card.width * -0.13, card.height * -0.135);
  return c;
}

/** The newest heroes have no portrait yet, but a card. */
async function portraitOf(name: string | undefined, crop: Omit<Art, "image">): Promise<Art | null> {
  const hero = findHero(name);
  if (!hero) return null;
  return loadRemote(getHeroPortraitUrl(hero.name))
    .catch(() => paintingOnCard(hero.imageUrl))
    .then(
      (image) => ({ image, ...crop }),
      () => null,
    );
}

/** The hero as the painting of a card, in the color of the class */
async function heroArt(
  name: string | undefined,
  crop: Omit<Art, "image">,
  scale: number,
): Promise<{ art: Art | null; tint: string }> {
  const art = (await portraitOf(name, crop)) ?? (await paint(KEY_ART, scale));
  const color = findHero(name)?.classes.find((c) => c in CLASS_TINT);
  return { art, tint: color ? CLASS_TINT[color] : KEY_ART.tint };
}

/** Only the colors of the painting, far out of focus */
function blur(art: Art | null): HTMLCanvasElement {
  const [tiny, t] = canvas(12, 12);
  t.fillStyle = "#1a1208";
  t.fillRect(0, 0, 12, 12);
  if (art) drawArt(t, { ...art, zoom: 1 }, 0, 0, 12, 12);
  const [soft, s] = canvas(48, 48);
  s.imageSmoothingQuality = "high";
  s.drawImage(tiny, -4, -4, 56, 56);
  return soft;
}

async function faceOf({ cards, year }: Pack, i: number, scale: number): Promise<CardFace> {
  const { id, hero, portraits, ...card } = cards[i];
  const painting = PAINTINGS[id];
  const [{ art, tint }, heroes] = await Promise.all([
    painting
      ? paint(painting, scale).then((found) => ({ art: found, tint: painting.tint }))
      : heroArt(
          hero,
          id === "year" ? { x: 0.5, y: 0.42, portrait: true } : { x: 0.5, y: 0.3, zoom: 1.12, portrait: true },
          scale,
        ),
    Promise.all((portraits ?? []).map((name) => portraitOf(name, { x: 0.5, y: 0.25, zoom: 1.5 }))),
  ]);
  return {
    ...card,
    art,
    tint,
    portraits: heroes.filter((p) => p !== null),
    serial: `FS${year.slice(2)} ${i + 1}/${cards.length}`,
  };
}

/** Starts to load everything the pack is drawn with, so the cards don't wait for each other. The
 *  wrapper shows the same painting as the last card, so that one comes first, or alone. */
export const loadPaintings = (pack: Pack, scale: number, onlyWrapper?: boolean) =>
  Promise.all(
    pack.cards
      .map((_, i) => i)
      .reverse()
      .slice(0, onlyWrapper ? 1 : undefined)
      .map((i) => faceOf(pack, i, scale)),
  );

export async function drawWrapper(
  { year, playerName, cards }: Pack,
  fonts: Fonts,
  scale: number,
): Promise<WrapperAssets> {
  const { art, tint } = await heroArt(cards.at(-1)?.hero, { x: 0.5, y: 0.42 }, scale);
  const others = cards.length - 1;
  const face = {
    year,
    name: playerName,
    contents: `${others} card${others === 1 ? "" : "s"} and 1 cold foil`,
    art,
    tint,
  };
  let back: Side | undefined;
  return {
    front: drawPack(face, fonts, { scale }),
    foil: drawPack(face, fonts, { scale: scale * 0.7, foil: true }),
    backdrop: blur(art),
    tint,
    back: () =>
      (back ??= {
        front: drawBack(year, fonts, { scale }),
        foil: drawBack(year, fonts, { scale: scale * 0.7, foil: true }),
      }),
  };
}

export async function drawCardAssets(pack: Pack, i: number, fonts: Fonts, scale: number): Promise<CardAssets> {
  const face = await faceOf(pack, i, scale);
  return {
    front: drawCard(face, fonts, { scale }),
    foil: drawCard(face, fonts, { scale: 0.5, foil: true }),
    backdrop: blur(face.art),
    rarity: face.rarity,
  };
}

/** For a card that isn't in the scene */
export const drawFace = async (pack: Pack, i: number, fonts: Fonts, scale: number, foil = false) =>
  drawCard(await faceOf(pack, i, scale), fonts, { scale, foil });
export const drawBackFace = drawBack;
