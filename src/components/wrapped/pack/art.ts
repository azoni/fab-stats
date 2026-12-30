/** Puts the paintings of a pack behind its print, for the cards and the wrapper. */
import { grandeurOf } from "@/lib/big-finishes";
import { eventColor } from "@/lib/event-borders";
import { isFoil, type WrappedCard } from "@/lib/wrapped-cards";
import { canvas, type Fonts, type Image } from "./canvas";
import { drawCard, drawPlates, fadeOf, type CardFace } from "./draw-card";
import { drawBack, drawBackPlate, drawPack, PACK_STANDING } from "./draw-pack";
import { KEY_ART, loadImage, loadPortrait, loadScene } from "./paintings";
import { empty, group, honored, portrait, scene, type Picture, type Standing } from "./picture";
import type { CardAssets, Honor, WrapperAssets } from "./view";

export { forgetPaintings } from "./paintings";

export interface Pack {
  year: string;
  playerName?: string;
  cards: WrappedCard[];
}

const STANDING: Record<"hero" | "year", Standing> = {
  hero: { head: 128, most: 150 },
  year: { head: 214, most: 150, year: { from: 80, to: 350, most: 240 } },
};

async function keyArt(scale: number): Promise<Picture> {
  const painting = await loadScene(KEY_ART);
  return painting ? scene(painting, scale) : empty(scale);
}

async function heroPicture(name: string | undefined, scale: number, standing: Standing) {
  const painting = await loadPortrait(name);
  return painting ? portrait(painting, scale, standing) : keyArt(scale);
}

/** How far down a head is that hides no more than the lower edge of a word. Long words have smaller letters. */
const headUnder = (word = "") => (word.length > 5 ? 206 : 300);

async function pictureOf({ id, hero, portraits, honor, number }: WrappedCard, scale: number): Promise<Picture> {
  if (id === "hero" || id === "year") return heroPicture(hero, scale, STANDING[id]);
  if (id === "big" && honor) {
    const [back, who] = await Promise.all([loadScene(KEY_ART), loadPortrait(hero)]);
    return back ? honored(back, who, eventColor(honor.eventType), headUnder(number), scale) : empty(scale);
  }
  const painting = loadScene(id);
  const heroes = (await Promise.all((portraits ?? []).map(loadPortrait))).filter((p) => p !== null);
  if (heroes.length) return group(await painting, heroes, scale);
  const back = await painting;
  return back ? scene(back, scale) : empty(scale);
}

/** Only the colors, far out of focus */
function blur({ art }: Picture): HTMLCanvasElement {
  const [tiny, t] = canvas(12, 12);
  t.drawImage(art, 0, 0, 12, 12);
  const [soft, s] = canvas(48, 48);
  s.drawImage(tiny, -4, -4, 56, 56);
  return soft;
}

/** The creases of the wrapper. Without them it's smooth: no slopes, no folds, no height. */
const loadFilm = (): Promise<Image> =>
  loadImage("/wrapped/film.webp").catch(() => {
    const [smooth, s] = canvas(2, 2);
    s.fillStyle = "#808080";
    s.fillRect(0, 0, 2, 2);
    s.fillStyle = "#000";
    s.fillRect(1, 1, 1, 1);
    return smooth;
  });

async function faceOf({ cards, year }: Pack, i: number, scale: number): Promise<CardFace> {
  // The year card is one of a kind, and also printed without the others
  const number = cards[i].id === "year" ? "1/1" : `${i + 1}/${cards.length}`;
  return {
    ...cards[i],
    picture: await pictureOf(cards[i], scale),
    serial: `FS${year.slice(2)} ${number}`,
  };
}

/** Starts to load everything the pack is drawn with, so the cards don't wait for each other. The
 *  wrapper shows the same painting as the last card, so that one comes first, or alone. */
export const loadPaintings = ({ cards }: Pack, onlyWrapper?: boolean) =>
  Promise.all([
    loadFilm(),
    ...[...cards]
      .reverse()
      .slice(0, onlyWrapper ? 1 : undefined)
      .flatMap(({ id, hero, portraits }) => [
        id === "hero" || id === "year" ? loadPortrait(hero) : loadScene(id),
        ...(portraits ?? []).map(loadPortrait),
      ]),
  ]);

export async function drawWrapper(
  { year, playerName, cards }: Pack,
  fonts: Fonts,
  scale: number,
): Promise<WrapperAssets> {
  const foils = cards.filter(isFoil).length;
  const ordinary = cards.length - foils;
  const film = loadFilm();
  const face = {
    year,
    name: playerName,
    contents: `${ordinary} card${ordinary === 1 ? "" : "s"} and ${foils} cold foil${foils === 1 ? "" : "s"}`,
    picture: await heroPicture(cards.at(-1)?.hero, scale, PACK_STANDING),
  };
  return {
    flat: () => drawPack(face, fonts, scale, "painted"),
    layers: () => ({
      print: drawPack(face, fonts, scale, "left out"),
      gold: drawPack(face, fonts, scale, "alone"),
    }),
    back: () => drawBack(year, fonts, scale),
    backPlate: () => drawBackPlate(year, fonts, scale),
    film: await film,
    backdrop: blur(face.picture),
  };
}

const honorOf = ({ id, honor }: WrappedCard): Honor | undefined =>
  id === "big" && honor
    ? { color: eventColor(honor.eventType), size: grandeurOf(honor), won: honor.result === "champion" }
    : undefined;

export async function drawCardAssets(pack: Pack, i: number, fonts: Fonts, scale: number): Promise<CardAssets> {
  const face = await faceOf(pack, i, scale);
  return {
    flat: () => drawCard(face, fonts, scale),
    layers: () => ({ picture: face.picture, plates: drawPlates(face, fonts, scale), fade: fadeOf(face) }),
    backdrop: blur(face.picture),
    rarity: face.rarity,
    foil: isFoil(face),
    honor: honorOf(pack.cards[i]),
  };
}

/** For a card that isn't in the scene */
export const drawFace = async (pack: Pack, i: number, fonts: Fonts, scale: number) =>
  drawCard(await faceOf(pack, i, scale), fonts, scale);
export const drawBackFace = drawBack;
