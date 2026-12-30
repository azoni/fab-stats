/** What the cards and the wrapper are drawn with. */

export type Ctx = CanvasRenderingContext2D;

export interface Fonts {
  /** Names and numbers */
  title: string;
  /** Everything to read */
  text: string;
}

export type Image = CanvasImageSource & { width: number; height: number };

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const C = { ink: "#070605", ivory: "#f4ead2", bone: "#bfae8c" };

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext("2d", { willReadFrequently: w < 64 })!; // A tiny one isn't worth the way to the graphics card and back
  ctx.imageSmoothingQuality = "high";
  return [c, ctx];
}

/** A gold that looks like metal in soft light: bright above, deep towards the foot, and a last glint. */
export function gold(ctx: Ctx, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, "#fff0c6");
  g.addColorStop(0.2, "#f8dd9c");
  g.addColorStop(0.5, "#deb263");
  g.addColorStop(0.78, "#b27d32");
  g.addColorStop(0.92, "#c99847");
  g.addColorStop(1, "#ebc67a");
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

/** The largest size at which the text fits the width. Leaves that font set. */
export function fit(ctx: Ctx, text: string, font: (size: number) => string, size: number, width: number): number {
  ctx.font = font(size);
  // Text grows evenly with its size
  const fitting = Math.max(20, Math.floor(size * Math.min(1, width / ctx.measureText(text).width)));
  ctx.font = font(fitting);
  return fitting;
}

/** Lines of about the same length, as few as fit the width */
export function balance(ctx: Ctx, text: string, width: number): string[] {
  const words = text.split(" ");
  const wrap = (limit: number) =>
    words.reduce<string[]>((lines, word) => {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && ctx.measureText(longer).width <= limit) lines[lines.length - 1] = longer;
      else lines.push(word);
      return lines;
    }, []);
  let lines = wrap(width);
  const { length } = lines;
  // The narrowest text with as many lines, so no word is left alone on the last one
  for (let limit = width * 0.95; length > 1 && limit > width * 0.4; limit -= width * 0.05) {
    const narrower = wrap(limit);
    if (narrower.length > length) break;
    lines = narrower;
  }
  return lines;
}
