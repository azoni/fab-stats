/** Draws the wrapper of the pack, and the back that all its cards have. */
import { C, canvas, fit, gold, roundRect, type Ctx, type Fonts } from "./canvas";
import { asPlates, CARD_H, CARD_W, FRAME, inColor, type Press } from "./draw-card";
import { near, PAINTED, type Picture, type Standing } from "./picture";

export const PACK_W = 1000;
export const PACK_H = 1640;
/** The sealed ends, top and bottom */
export const CRIMP = 104;
/** Where the painting begins. The year behind the hero is a little lower than on the card. */
const PAINTING = 150;
export const PACK_STANDING: Standing = { head: 262, most: 260, year: { from: 106, to: 380, most: 330 } };

export interface PackFace {
  year: string;
  name?: string;
  contents: string;
  picture: Picture;
}

/** The FaB Stats mark: a card with a red, a yellow and a blue bar */
function drawMark(ctx: Ctx, x: number, y: number, h: number, line: string | CanvasGradient, bars: boolean) {
  const u = h / 20;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2 * u;
  ctx.strokeStyle = line;
  roundRect(ctx, -7 * u, -10 * u, 14 * u, 20 * u, 2 * u);
  ctx.stroke();
  if (bars) {
    ctx.fillStyle = "#E53935";
    ctx.fillRect(-4.5 * u, 1 * u, 2 * u, 3 * u);
    ctx.fillStyle = "#FBC02D";
    ctx.fillRect(-1 * u, -2 * u, 2 * u, 6 * u);
    ctx.fillStyle = "#1E88E5";
    ctx.fillRect(2.5 * u, -6 * u, 2 * u, 10 * u);
  }
  ctx.restore();
}

/**
 * The front of the wrapper. `gold` is where the metal goes: painted like gold, left out because it's
 * real in 3D, or nothing but the places for it, white on black.
 */
export function drawPack(
  { year, name, contents, picture }: PackFace,
  fonts: Fonts,
  scale: number,
  metal: "painted" | "left out" | "alone",
): HTMLCanvasElement {
  const [W, H] = [PACK_W, PACK_H];
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  const alone = metal === "alone";
  const font = (size: number) => `700 ${size}px ${fonts.title}`;
  const shine = (y0: number, y1: number) => (alone ? "#fff" : gold(ctx, y0, y1));
  /** In gold. Where the gold is left out, only its shadow is printed. */
  const large = (words: string, size: number, width: number, y: number, from: "top" | "base") => {
    const s = fit(ctx, words, font, size, width);
    const { actualBoundingBoxAscent: up } = ctx.measureText(words);
    const base = from === "top" ? y + up : y;
    ctx.save();
    if (!alone) {
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 36 * scale;
      ctx.shadowOffsetY = 8 * scale;
    }
    ctx.fillStyle = metal === "left out" ? "#2a1d0c" : shine(base - up, base);
    ctx.fillText(words, W / 2, base);
    ctx.restore();
    return s;
  };

  ctx.fillStyle = alone ? "#000" : C.ink;
  ctx.fillRect(0, 0, W, H);
  if (!alone) {
    ctx.drawImage(picture.art, 0, PAINTING, W, PAINTED);
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    for (const [y, a] of [
      [PAINTING, 1],
      [PAINTING + 90, 0.72],
      [PAINTING + 330, 0],
      [800, 0],
      [1010, 0.55],
      [1210, 0.96],
      [1250, 1],
    ])
      fade.addColorStop(y / H, `rgba(7,6,5,${a})`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
  }
  large(year, 900, 880, 256, "top");
  const front = near(picture);
  if (front) {
    ctx.save();
    if (alone) {
      const g = front.getContext("2d")!;
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#000";
      g.fillRect(0, 0, front.width, front.height);
    } else {
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 36 * scale;
    }
    ctx.drawImage(front, 0, PAINTING, W, PAINTED);
    ctx.restore();
    if (!alone) {
      const fade = ctx.createLinearGradient(0, 800, 0, 1250);
      for (const [y, a] of [
        [0, 0],
        [0.47, 0.55],
        [0.91, 0.96],
        [1, 1],
      ])
        fade.addColorStop(y, `rgba(7,6,5,${a})`);
      ctx.fillStyle = fade;
      ctx.fillRect(0, 800, W, H - 800);
    }
  }

  // Who made it
  ctx.font = font(50);
  const w = ctx.measureText("FaB Stats").width;
  drawMark(ctx, W / 2 - w / 2 - 14, 182, 62, metal === "left out" ? "#2a1d0c" : shine(150, 214), !alone);
  ctx.fillStyle = metal === "left out" ? "#2a1d0c" : shine(160, 202);
  ctx.fillText("FaB Stats", W / 2 + 26, 199);

  large("Wrapped", 260, 800, 1216, "base");
  if (!alone) {
    if (name) {
      fit(ctx, name, font, 78, 760);
      ctx.fillStyle = C.ivory;
      ctx.fillText(name, W / 2, 1350);
    }
    ctx.font = `italic 500 42px ${fonts.text}`;
    ctx.fillStyle = C.bone;
    ctx.fillText(contents, W / 2, name ? 1416 : 1350);
  }

  for (const y of [CRIMP + 16, H - CRIMP - 19]) {
    ctx.fillStyle = metal === "left out" ? "#2a1d0c" : shine(y, y + 3);
    ctx.fillRect(0, y, W, 3);
  }
  return c;
}

/** Lines like those on banknotes and share certificates */
function rosette(ctx: Ctx, cx: number, cy: number, r0: number, r1: number, petals: number, rings: number) {
  const steps = Math.max(240, petals * 28);
  for (let i = 0; i < rings; i++) {
    const phase = (i / rings) * Math.PI * 2;
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const r = r0 + (r1 - r0) * (0.5 + 0.5 * Math.sin(petals * a + phase));
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.stroke();
  }
}

/** Rays around a medal. Only gold, on ink. */
function printBack({ ctx, fonts, ink }: Press, year: string, bars: boolean) {
  const [W, H] = [CARD_W, CARD_H];
  const [x, y] = [W / 2, H / 2];
  const metal = ink("gold", 60, H - 60);
  ctx.textAlign = "center";
  ctx.strokeStyle = metal;
  ctx.save();
  roundRect(ctx, FRAME.inset + 16, FRAME.inset + 16, W - 2 * FRAME.inset - 32, H - 2 * FRAME.inset - 32, 12);
  ctx.clip();
  ctx.lineWidth = 1.6;
  const rays = 144;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const from = [330, 420, 372, 420][i % 4];
    ctx.globalAlpha = [0.8, 0.42, 0.6, 0.42][i % 4];
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
    ctx.lineTo(x + Math.cos(a) * 900, y + Math.sin(a) * 900);
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.8;
  rosette(ctx, x, y, 236, 318, 36, 9);
  ctx.globalAlpha = 1;
  for (const [r, line] of [
    [226, 5],
    [212, 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = line;
    ctx.stroke();
  }
  ctx.lineWidth = 1.6;
  roundRect(ctx, FRAME.inset + 16, FRAME.inset + 16, W - 2 * FRAME.inset - 32, H - 2 * FRAME.inset - 32, 12);
  ctx.stroke();
  drawMark(ctx, x, y - 34, 186, ink("gold", y - 130, y + 60), bars);
  ctx.font = `700 74px ${fonts.title}`;
  ctx.fillStyle = ink("gold", y + 88, y + 142);
  ctx.fillText(year, x, y + 142);
}

/** The back of a card, painted */
export function drawBack(year: string, fonts: Fonts, scale = 1): HTMLCanvasElement {
  const [W, H] = [CARD_W, CARD_H];
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  const g = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 860);
  g.addColorStop(0, "#2c1210");
  g.addColorStop(1, "#080504");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  printBack(inColor(ctx, fonts), year, true);
  ctx.strokeStyle = gold(ctx, FRAME.inset, H - FRAME.inset);
  ctx.lineWidth = FRAME.line;
  roundRect(ctx, FRAME.inset, FRAME.inset, W - 2 * FRAME.inset, H - 2 * FRAME.inset, FRAME.r);
  ctx.stroke();
  return c;
}

/** The gold of the back alone, red on black */
export function drawBackPlate(year: string, fonts: Fonts, scale = 1): HTMLCanvasElement {
  const [c, ctx] = canvas(CARD_W * scale, CARD_H * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  printBack(asPlates(ctx, fonts), year, false);
  return c;
}
