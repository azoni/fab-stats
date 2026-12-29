/** What the cards and the wrapper are drawn with. */

export type Ctx = CanvasRenderingContext2D;

export interface Fonts {
  /** Names, numbers and labels */
  title: string;
  /** Rules text */
  text: string;
}

export type Image = CanvasImageSource & { width: number; height: number };

export interface Art {
  image: Image;
  /** The part that has to stay visible, 0 to 1 from the left and from the top */
  x?: number;
  y?: number;
  zoom?: number;
  /** A portrait: it starts under the name plate, so the plate never covers a head */
  portrait?: boolean;
}

export interface DrawOptions {
  scale?: number;
  /** Only the places with metal on them: white for gold print, dark red for cold foil, green for engraved lines */
  foil?: boolean;
}

export const C = {
  black: "#0b0907",
  gold: "#f0bd55",
  parchment: "#f0e6cd",
  parchmentDeep: "#d8c59b",
  ink: "#1d150d",
  inkSoft: "#5d4c37",
};

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  // A tiny one isn't worth the way to the graphics card and back
  return [c, c.getContext("2d", { willReadFrequently: w < 64 })!];
}

/** A gold that looks like metal: light from above, a dark horizon, light again. */
export function metal(ctx: Ctx, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#ffe9ae");
  g.addColorStop(0.28, "#f4c764");
  g.addColorStop(0.5, "#c98d34");
  g.addColorStop(0.56, "#a56c22");
  g.addColorStop(0.72, "#f0bf5e");
  g.addColorStop(1, "#ffe5a4");
  return g;
}

/** `ctx.roundRect` is missing in browsers from before 2023. */
export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A plate with its corners cut in, as on engraved name plates. */
export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, cut: number) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.arc(x + w, y, cut, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - cut);
  ctx.arc(x + w, y + h, cut, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(x + cut, y + h);
  ctx.arc(x, y + h, cut, 0, -Math.PI / 2, true);
  ctx.lineTo(x, y + cut);
  ctx.arc(x, y, cut, Math.PI / 2, 0, true);
  ctx.closePath();
}

/** Everything with lines on it is drawn at least twice: in color, and where its metal is. */
const rosettes = new Map<string, Path2D[]>();

/** Lines like those on banknotes and share certificates. */
export function rosette(ctx: Ctx, cx: number, cy: number, r0: number, r1: number, petals: number, rings: number) {
  const key = [cx, cy, r0, r1, petals, rings].join();
  let paths = rosettes.get(key);
  if (!paths) {
    const steps = Math.max(240, petals * 28);
    paths = Array.from({ length: rings }, (_, i) => {
      const phase = (i / rings) * Math.PI * 2;
      const path = new Path2D();
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const r = r0 + (r1 - r0) * (0.5 + 0.5 * Math.sin(petals * a + phase));
        path.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      return path;
    });
    rosettes.set(key, paths);
  }
  paths.forEach((path) => ctx.stroke(path));
}

/** A line with a small stone in the middle */
export function ornament(ctx: Ctx, x: number, y: number, w: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - 20, y);
  ctx.moveTo(x + 20, y);
  ctx.lineTo(x + w / 2, y);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

let grainTile: HTMLCanvasElement | null = null;

/** The grain of paper and printed film */
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number, alpha: number) {
  if (!grainTile) {
    const [c, g] = canvas(256, 256);
    const data = g.createImageData(256, 256);
    let seed = 7;
    for (let i = 0; i < data.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = seed & 255;
      data.data[i + 3] = 255;
    }
    g.putImageData(data, 0, 0);
    grainTile = c;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(grainTile, "repeat")!;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Fills the box with the picture, as `object-fit: cover` does */
export function drawArt(ctx: Ctx, art: Art, x: number, y: number, w: number, h: number) {
  const { width, height } = art.image;
  const scale = Math.max(w / width, h / height) * (art.zoom ?? 1);
  const sw = w / scale;
  const sh = h / scale;
  const sx = Math.min(Math.max((art.x ?? 0.5) * width - sw / 2, 0), width - sw);
  const sy = Math.min(Math.max((art.y ?? 0.5) * height - sh / 2, 0), height - sh);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art.image, sx, sy, sw, sh, x, y, w, h);
}

/** The largest size at which the text fits the width. Leaves that font set. */
export function fit(ctx: Ctx, text: string, font: (size: number) => string, size: number, width: number): number {
  ctx.font = font(size);
  // Text grows evenly with its size, so one look tells about where to start
  const about = (size * width) / ctx.measureText(text).width;
  let s = Math.max(20, size - 2 * Math.max(0, Math.ceil((size - about) / 2) - 1));
  for (; s > 20; s -= 2) {
    ctx.font = font(s);
    if (ctx.measureText(text).width <= width) break;
  }
  ctx.font = font(s);
  return s;
}

/** `t` of the way from one color to the other */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [a, b].map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i] - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
