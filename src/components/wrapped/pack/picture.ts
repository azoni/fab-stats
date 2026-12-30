/**
 * What a card shows behind its print, in layers: the painting, the same without whoever stands in
 * front, and a relief of all of it. In 3D the layers move against each other.
 */
import { canvas, type Box, type Ctx, type Image } from "./canvas";
import { cutOut, topOf, type Painting } from "./paintings";

/** In the units of a card, which is 1000 wide and 1400 high */
const W = 1000;
export const PAINTED = 1100;

export interface Picture {
  /** W x PAINTED */
  art: HTMLCanvasElement;
  /** The background alone, small and soft: it's only seen beside an outline */
  far: HTMLCanvasElement;
  relief: Image | null;
  /** Where the relief lies */
  place: Box;
}

const FAR_W = 250;

function drawPainting(ctx: Ctx, { image, crop, dim }: Painting, to: Box) {
  ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, to.x, to.y, to.w, to.h);
  if (dim) {
    ctx.fillStyle = `rgba(7,6,5,${dim})`;
    ctx.fillRect(to.x, to.y, to.w, to.h);
  }
}

/** The colors around whoever stands in front grow into the place behind them. */
function background(painting: Painting, w: number, h: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  drawPainting(ctx, painting, { x: 0, y: 0, w, h });
  if (!painting.relief) return c;
  const mask = cutOut(painting.relief);
  ctx.globalCompositeOperation = "destination-out";
  // Drawn a few times around its place, it takes the hem of colors away, too
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.drawImage(mask, Math.cos(a) * w * 0.012, Math.sin(a) * w * 0.012, w, h);
  }
  const [small, s] = canvas(w, h);
  s.drawImage(c, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  let level = small;
  for (let size = 2; w / size >= 3; size *= 2) {
    const [next, n] = canvas(Math.max(w / size, 1), Math.max(h / size, 1));
    n.drawImage(level, 0, 0, next.width, next.height);
    ctx.drawImage(next, 0, 0, w, h);
    level = next;
  }
  ctx.fillStyle = "#1a1612";
  ctx.fillRect(0, 0, w, h);
  return c;
}

/** The painting over the whole width. Above it, its background goes on like in a mirror. */
function layered(painting: Painting, place: Box, scale: number): Picture {
  const [art, ctx] = canvas(W * scale, PAINTED * scale);
  ctx.scale(scale, scale);
  const [far, f] = canvas(FAR_W, (FAR_W * PAINTED) / W);
  f.scale(FAR_W / W, FAR_W / W);
  const alone = background(painting, FAR_W, (FAR_W * place.h) / place.w);
  const { x, y, w, h } = place;

  const above = (g: Ctx, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect(0, 0, W, y + 1);
    g.clip();
    g.translate(0, y * 2);
    g.scale(1, -1);
    draw();
    g.restore();
  };
  f.drawImage(alone, x, y, w, h);
  if (y > 0) {
    above(f, () => f.drawImage(alone, x, y, w, h));
    above(ctx, () => ctx.drawImage(alone, x, y, w, h));
    // Sharp where nobody stands
    if (painting.relief) {
      const [sharp, s] = canvas(W * scale, y * scale + 2);
      s.scale(scale, scale);
      drawPainting(s, painting, { x, y: 0, w, h });
      s.globalCompositeOperation = "destination-out";
      const mask = cutOut(painting.relief);
      for (const d of [-18, 0, 18]) s.drawImage(mask, x + d, 0, w, h);
      ctx.save();
      ctx.translate(0, y);
      ctx.scale(1, -1);
      ctx.drawImage(sharp, 0, 0, W, y + 2 / scale);
      ctx.restore();
    }
  }
  drawPainting(ctx, painting, place);
  return { art, far, relief: painting.relief, place };
}

/** Where a hero stands on a card or the wrapper */
export interface Standing {
  /** How far down the head begins */
  head: number;
  /** The painting moves down for that, but no further than this */
  most: number;
  /** A year behind the hero: from here to there it has to stay readable. For that, the painting
   *  moves down further. */
  year?: { from: number; to: number; most: number };
}

/** How much may be behind the hero: of the whole year, and of one of its digits */
const HIDDEN = { year: 0.27, digit: 0.4 };

/** Whether a year between these heights stays readable behind the hero */
function readable(relief: Image, { x, y, w, h }: Box, from: number, to: number): boolean {
  const N = 32;
  const [left, right] = [60, W - 60];
  const [, ctx] = canvas(N, N);
  ctx.scale(N / (right - left), N / (to - from));
  ctx.drawImage(cutOut(relief), x - left, y - from, w, h);
  const { data } = ctx.getImageData(0, 0, N, N);
  const digits = [0, 0, 0, 0];
  for (let i = 0; i < N * N; i++) if (data[i * 4 + 3] > 128) digits[Math.floor(((i % N) / N) * 4)]++;
  const all = digits.reduce((sum, n) => sum + n, 0);
  return all <= N * N * HIDDEN.year && Math.max(...digits) <= ((N * N) / 4) * HIDDEN.digit;
}

export function portrait(painting: Painting, scale: number, { head, most, year }: Standing): Picture {
  const { crop, relief } = painting;
  // The painting on a card is wider than high
  const h = Math.max((W * crop.h) / crop.w, 960);
  const w = (h * crop.w) / crop.h;
  const place = { x: (W - w) / 2, y: Math.min(Math.max(head - topOf(painting) * h, 0), most), w, h };
  if (relief && year) while (place.y < year.most && !readable(relief, place, year.from, year.to)) place.y += 15;
  // On a whole pixel, or its edge would show as a line
  place.y = Math.round(place.y * scale) / scale;
  return layered(painting, place, scale);
}

export function scene(painting: Painting, scale: number): Picture {
  const { crop } = painting;
  return layered(painting, { x: 0, y: 0, w: W, h: (W * crop.h) / crop.w }, scale);
}

/** Where a hero stands in front of a painting: the middle, the top, the size, and whose place it is */
type Place = [x: number, y: number, size: number, who: number];

/** Up to five heroes, from the back to the front */
const PLACES: Record<number, Place[]> = {
  1: [[500, 60, 980, 0]],
  2: [
    [690, 70, 820, 1],
    [310, 150, 880, 0],
  ],
  3: [
    [225, 70, 700, 1],
    [775, 70, 700, 2],
    [500, 200, 860, 0],
  ],
  4: [
    [235, 60, 670, 2],
    [765, 60, 670, 3],
    [325, 290, 760, 1],
    [690, 290, 760, 0],
  ],
  5: [
    [500, 24, 610, 4],
    [185, 100, 650, 2],
    [815, 100, 650, 3],
    [300, 320, 740, 1],
    [700, 320, 760, 0],
  ],
};

/** Heroes in front of a painting. The one played most stands in front. */
export function group(
  back: Painting | null,
  heroes: Painting[],
  scale: number,
  places: Place[] = PLACES[heroes.length],
): Picture {
  const [art, ctx] = canvas(W * scale, PAINTED * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#101411";
  ctx.fillRect(0, 0, W, PAINTED);
  if (back) drawPainting(ctx, back, { x: 0, y: 0, w: W, h: (W * back.crop.h) / back.crop.w });
  ctx.fillStyle = "rgba(7,10,9,0.4)";
  ctx.fillRect(0, 0, W, PAINTED);
  const [far, f] = canvas(FAR_W, (FAR_W * PAINTED) / W);
  f.drawImage(art, 0, 0, far.width, far.height);

  const TILE = 512;
  const tileH = Math.round((TILE * PAINTED) / W);
  const [relief, r] = canvas(TILE * 2, tileH * 2);
  r.fillStyle = "#000";
  r.fillRect(0, 0, TILE * 2, tileH);
  r.fillStyle = "#808080";
  r.fillRect(0, tileH, TILE * 2, tileH);

  places.forEach(([x, y, size, who], i) => {
    const hero = heroes[who];
    const [w, h] = [size, (size * hero.crop.h) / hero.crop.w];
    const place = { x: x - w / 2, y, w, h };
    const N = 512;
    // Soft at the sides and at the foot, so no portrait ends in a straight line
    const [shape, s] = canvas(N, N);
    s.fillStyle = "#fff";
    if (hero.relief) s.drawImage(cutOut(hero.relief), 0, 0, N, N);
    else s.fillRect(0, 0, N, N);
    s.globalCompositeOperation = "destination-in";
    for (const [dx, dy, from, to] of [
      [1, 0, 0.13, 0.87],
      [0, 1, 0.05, 0.72],
    ]) {
      const soft = s.createLinearGradient(0, 0, dx * N, dy * N);
      soft.addColorStop(0, "transparent");
      soft.addColorStop(from, "#000");
      soft.addColorStop(to, "#000");
      soft.addColorStop(1, "transparent");
      s.fillStyle = soft;
      s.fillRect(0, 0, N, N);
    }
    const cut = (draw: (g: Ctx) => void, px: number) => {
      const [c, g] = canvas(px, (px * h) / w);
      draw(g);
      g.globalCompositeOperation = "destination-in";
      g.drawImage(shape, 0, 0, c.width, c.height);
      return c;
    };
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 44 * scale;
    const picture = cut((g) => drawPainting(g, hero, { x: 0, y: 0, w: g.canvas.width, h: g.canvas.height }), w * scale);
    ctx.drawImage(picture, place.x, place.y, w, h);
    ctx.restore();

    const k = TILE / W;
    [0, 1, 2, 3].forEach((tile) => {
      const [ox, oy] = [(tile % 2) * TILE, tile > 1 ? tileH : 0];
      const layer = cut((g) => {
        const { width, height } = g.canvas;
        if (tile > 0 && hero.relief) {
          const [tw, th] = [hero.relief.width / 2, hero.relief.height / 2];
          g.drawImage(hero.relief, (tile % 2) * tw, tile > 1 ? th : 0, tw, th, 0, 0, width, height);
        } else {
          g.fillStyle = tile === 0 ? "#fff" : "#808080";
          g.fillRect(0, 0, width, height);
        }
        if (tile === 1) {
          // Every row stands nearer than the one behind it
          g.fillStyle = `rgba(${i % 2 ? "255,255,255" : "0,0,0"},0.25)`;
          g.fillRect(0, 0, width, height);
        }
      }, w * k);
      r.save();
      r.beginPath();
      r.rect(ox, oy, TILE, tileH);
      r.clip();
      r.drawImage(layer, ox + place.x * k, oy + place.y * k, w * k, h * k);
      r.restore();
    });
  });
  return { art, far, relief, place: { x: 0, y: 0, w: W, h: PAINTED } };
}

/** The painting in the light of one color, brightest behind whoever stands in front of it */
function bathed({ crop, ...painting }: Painting, color: string): Painting {
  const w = 900;
  const h = Math.round((w * crop.h) / crop.w);
  const [image, ctx] = canvas(w, h);
  const all = { x: 0, y: 0, w, h };
  drawPainting(ctx, { ...painting, crop }, all);
  const wash = (how: GlobalCompositeOperation, ...stops: [at: number, color: string][]) => {
    const light = ctx.createRadialGradient(w / 2, h * 0.36, 0, w / 2, h * 0.36, h * 0.78);
    for (const [at, c] of stops) light.addColorStop(at, c);
    ctx.globalCompositeOperation = how;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
  };
  wash("color", [0, color], [1, color]);
  // The color once more: dark yellow would be olive without it
  wash("multiply", [0, "#fff"], [0.55, color], [1, color]);
  wash("multiply", [0, "#fff"], [0.45, "#c4c4c4"], [1, "#333"]);
  wash("screen", [0, color], [0.5, "#000"], [1, "#000"]);
  return { image, crop: all, relief: null };
}

const HONORED = 980;

/** A hero in the light of a big event, with the head this far down */
export function honored(back: Painting, hero: Painting | null, color: string, head: number, scale: number): Picture {
  const light = bathed(back, color);
  if (!hero) return scene(light, scale);
  const h = (HONORED * hero.crop.h) / hero.crop.w;
  return group(light, [hero], scale, [[W / 2, head - topOf(hero) * h, HONORED, 0]]);
}

/** Nothing but dark: for a card whose painting didn't load */
export function empty(scale: number): Picture {
  const [art, ctx] = canvas(W * scale, PAINTED * scale);
  const g = ctx.createRadialGradient(500 * scale, 420 * scale, 0, 500 * scale, 420 * scale, 760 * scale);
  g.addColorStop(0, "#4a3820");
  g.addColorStop(1, "#0d0a07");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, art.width, art.height);
  return { art, far: art, relief: null, place: { x: 0, y: 0, w: W, h: PAINTED } };
}

/** Only what stands in front */
export function near({ art, relief, place }: Picture): HTMLCanvasElement | null {
  if (!relief) return null;
  const [c, ctx] = canvas(art.width, art.height);
  const k = art.width / W;
  ctx.drawImage(cutOut(relief), place.x * k, place.y * k, place.w * k, place.h * k);
  ctx.globalCompositeOperation = "source-in";
  ctx.drawImage(art, 0, 0);
  return c;
}
