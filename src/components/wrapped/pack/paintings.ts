/**
 * The paintings of a pack, and what stands where in them: in front of the background there is a
 * hero, an army, a castle. `public/wrapped/relief` knows that for almost every painting.
 */
import { getHeroByName, getHeroPortraitUrl, resolveHeroName } from "@/lib/heroes";
import { cdnImageUrl } from "@/lib/image-cdn";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { canvas, type Box, type Image } from "./canvas";

export interface Painting {
  image: Image;
  /** The part of it that's used, in its own pixels */
  crop: Box;
  /** One grey picture of the same part with four tiles. Null: the painting stays flat. */
  relief: Image | null;
  /** How much darker it gets, 0 to 1. Gold needs that in front of a bright sky. */
  dim?: number;
}

/** Where the tiles are: what stands in front, how near it is, how steep it is to the right and upwards */
const CUT_OUT = [0, 0] as const;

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

export function loadImage(src: string): Promise<Image> {
  let image = images.get(src);
  if (!image) {
    // The first ones are what the wrapper waits for. The others mustn't slow them down.
    image = loadBitmap(src, images.size < 3 ? "high" : "low").catch((error) => {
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

const loadRelief = (name: string) => loadImage(`/wrapped/relief/${name}.webp`).catch(() => null);

/** The general painting for a hero without any picture, and for a player whose heroes aren't known */
export const KEY_ART = "rival";

/** The paintings of the cards without a hero, and the part of each that shows, 0 to 1 */
const SCENES: Record<string, { file: string; x: number; w: number; dim?: number }> = {
  grind: { file: "hunted-key-art", x: 0.262, w: 0.5208 },
  bench: { file: "lore-aria-matte", x: 0.13, w: 0.5208 },
  calendar: { file: "tales-of-aria-key-art", x: 0.25, w: 0.62, dim: 0.24 },
  streak: { file: "lore-volcor-matte", x: 0.012, w: 0.5208 },
  rival: { file: "monarch-key-art", x: 0.236, w: 0.5208, dim: 0.16 },
  home: { file: "lore-solana-matte", x: 0.112, w: 0.5208, dim: 0.1 },
  cut: { file: "wtr-key-art-v1", x: 0.205, w: 0.6 },
};

/** Null if it doesn't load: then the card has no painting, but everything else. */
export async function loadScene(name: string): Promise<Painting | null> {
  const scene = SCENES[name];
  if (!scene) return null;
  const src = buildOptimizedImageUrl(`/backgrounds/fab-official/${scene.file}.webp`, 1600, 74);
  const [image, relief] = await Promise.all([loadImage(src).catch(() => null), loadRelief(`scene-${name}`)]);
  if (!image) return null;
  const crop = { x: scene.x * image.width, y: 0, w: scene.w * image.width, h: image.height };
  return { image, crop, relief, dim: scene.dim };
}

/** What the relief of a picture is called: like its file, in plain letters */
export const reliefName = (url: string) =>
  decodeURIComponent(url.split("/").pop()!)
    .replace(/\.\w+$/, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const findHero = (name: string | undefined) => (name ? getHeroByName(resolveHeroName(name) || name) : undefined);

async function loadRemote(url: string, part?: Box): Promise<Painting> {
  const [image, relief] = await Promise.all([
    loadImage(cdnImageUrl(url, { w: 900, q: 80 })),
    loadRelief(reliefName(url)),
  ]);
  const { x, y, w, h } = part ?? { x: 0, y: 0, w: 1, h: 1 };
  const { width, height } = image;
  return { image, relief, crop: { x: x * width, y: y * height, w: w * width, h: h * height } };
}

/** The painting on a hero's own card, without the frame and the text */
const ON_CARD: Box = { x: 0.13, y: 0.135, w: 0.74, h: 0.43 };

/** The newest heroes have no portrait yet, but a card. */
export async function loadPortrait(name: string | undefined): Promise<Painting | null> {
  const hero = findHero(name);
  if (!hero) return null;
  const portrait = getHeroPortraitUrl(hero.name);
  return (portrait ? loadRemote(portrait) : Promise.reject(NOT_THERE))
    .catch(() => (hero.imageUrl ? loadRemote(hero.imageUrl, ON_CARD) : null))
    .catch(() => null);
}

const cutOuts = new WeakMap<object, HTMLCanvasElement>();

/** What stands in front, as something to cut out with: clear where the background is */
export function cutOut(relief: Image): HTMLCanvasElement {
  let mask = cutOuts.get(relief);
  if (!mask) {
    const [w, h] = [relief.width / 2, relief.height / 2];
    mask = document.createElement("canvas");
    mask.width = w;
    mask.height = h;
    const ctx = mask.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(relief, CUT_OUT[0] * w, CUT_OUT[1] * h, w, h, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      // A little inside of the outline, or a hem of background comes along
      const t = Math.min(Math.max((data[i] / 255 - 0.3) / 0.5, 0), 1);
      data[i + 3] = t * t * (3 - 2 * t) * 255;
      data[i] = data[i + 1] = data[i + 2] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    cutOuts.set(relief, mask);
  }
  return mask;
}

/** How far down the head of a hero begins, 0 to 1 */
export function topOf({ relief }: Painting): number {
  if (!relief) return 0.1;
  const N = 40;
  const [, ctx] = canvas(N, N);
  ctx.drawImage(cutOut(relief), 0, 0, N, N);
  const { data } = ctx.getImageData(0, 0, N, N);
  for (let y = 0; y < N; y++) {
    let solid = 0;
    for (let x = N * 0.2; x < N * 0.8; x++) if (data[(y * N + x) * 4 + 3] > 128) solid++;
    if (solid >= 4) return y / N;
  }
  return 0.1;
}
