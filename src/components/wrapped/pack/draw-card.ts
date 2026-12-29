/**
 * Draws the cards of the Wrapped pack. The same drawing is the front of the card in 3D, the card
 * on the page, and the card where a browser has no 3D, so they always look the same.
 */
import type { Rarity, WrappedCard } from "@/lib/wrapped-cards";
import {
  C,
  canvas,
  drawArt,
  fit,
  grain,
  metal,
  mix,
  ornament,
  plate,
  rosette,
  roundRect,
  type Art,
  type Ctx,
  type DrawOptions,
  type Fonts,
} from "./canvas";
import { drawRich, richLines } from "./rich-text";

export const CARD_W = 1000;
export const CARD_H = 1400;

const RARITY_COLOR: Record<Rarity, string> = {
  Rare: "#3f7fd0",
  "Super Rare": "#8d57cf",
  Majestic: "#cf3a34",
  Legendary: "#e8962a",
  Fabled: "#cfd6ff",
};

/** A card with everything it's drawn with */
export interface CardFace extends Pick<
  WrappedCard,
  "name" | "type" | "number" | "unit" | "text" | "flavor" | "rarity" | "months" | "columns" | "ribbon"
> {
  art: Art | null;
  portraits?: Art[];
  /** The small print at the foot */
  serial: string;
  /** The color of the name plate */
  tint: string;
}

interface Pen {
  ctx: Ctx;
  foil: boolean;
  title: (weight: number) => (size: number) => string;
  text: (style: string) => (size: number) => string;
}

const W = CARD_W;
const H = CARD_H;
const MARGIN = 40;
const NAME = { x: 92, y: 62, w: W - 184, h: 96, cut: 20 };

/** Gold print: white in the foil drawing */
const gold = ({ ctx, foil }: Pen, y0: number, y1: number) => (foil ? "#fff" : metal(ctx, y0, y1));

export function drawCard(
  face: CardFace,
  fonts: Fonts,
  { scale = 1, foil = false }: DrawOptions = {},
): HTMLCanvasElement {
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  const pen: Pen = {
    ctx,
    foil,
    title: (weight) => (size) => `${weight} ${size}px ${fonts.title}`,
    text: (style) => (size) => `${style} ${size}px ${fonts.text}`,
  };
  const box = { top: face.columns ? 922 : 930, bottom: 1300 };

  ctx.fillStyle = foil ? "#000" : C.black;
  ctx.fillRect(0, 0, W, H);
  drawPainting(pen, face);
  drawTextBox(pen, box);
  ctx.strokeStyle = gold(pen, MARGIN, H - 90);
  ctx.lineWidth = 5;
  roundRect(ctx, MARGIN, MARGIN, W - MARGIN * 2, H - MARGIN - 92, 30);
  ctx.stroke();
  drawName(pen, face);
  drawNumber(pen, face);
  if (face.months) drawMonths(pen, face.months);
  if (face.portraits) drawPortraits(pen, face.portraits);
  if (!foil && face.columns) drawYear(pen, face, face.columns, box.top);
  else if (!foil) drawRules(pen, face, box);
  if (face.ribbon) drawRibbon(pen, face.ribbon, face.tint, box.top - 30);
  if (face.rarity) drawRarity(pen, face.rarity, box.bottom - 30);
  drawFoot(pen, face);
  return c;
}

function drawPainting({ ctx, foil }: Pen, { art, columns }: CardFace) {
  const bottom = columns ? 990 : 940;
  const [w, h] = [W - MARGIN * 2, bottom - MARGIN];
  if (foil && !columns) return;
  ctx.save();
  roundRect(ctx, MARGIN, MARGIN, w, h, 26);
  if (foil) {
    // The whole painting of the year card is foil
    ctx.fillStyle = "#5a0000";
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(0,255,0,0.75)";
    ctx.lineWidth = 2.4;
    rosette(ctx, W / 2, 420, 170, 420, 24, 20);
    rosette(ctx, W / 2, 420, 420, 860, 36, 20);
  } else {
    ctx.clip();
    if (art?.portrait) drawPortrait(ctx, art, MARGIN, MARGIN, w, h, 74);
    else if (art) drawArt(ctx, art, MARGIN, MARGIN, w, h);
    const shade = ctx.createLinearGradient(0, MARGIN, 0, bottom);
    shade.addColorStop(0, "rgba(8,6,4,0.5)");
    shade.addColorStop(0.16, "rgba(8,6,4,0)");
    shade.addColorStop(columns ? 0.62 : 0.42, "rgba(8,6,4,0)");
    shade.addColorStop(1, "rgba(8,6,4,0.9)");
    ctx.fillStyle = shade;
    ctx.fillRect(MARGIN, MARGIN, W, bottom);
  }
  ctx.restore();
}

/** A portrait that begins under the name plate. Behind the plate its colors just go on. */
function drawPortrait(ctx: Ctx, art: Art, x: number, y: number, w: number, h: number, from: number) {
  const [tiny, t] = canvas(24, 24);
  drawArt(t, { ...art, y: 0.2, zoom: 1 }, 0, 0, 24, 24);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tiny, x - 30, y - 30, w + 60, h + 60);
  const k = ctx.getTransform().a;
  const [sharp, g] = canvas(w * k, (h - from) * k);
  g.scale(k, k);
  drawArt(g, art, 0, 0, w, h - from);
  const fade = g.createLinearGradient(0, 0, 0, 56);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "#000");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  ctx.drawImage(sharp, x, y + from, w, h - from);
}

function drawTextBox(pen: Pen, { top, bottom }: { top: number; bottom: number }) {
  const { ctx, foil } = pen;
  const middle = (top + bottom) / 2;
  const outline = (inner = 0) => plate(ctx, 64 + inner, top + inner, W - 128 - inner * 2, bottom - top - inner * 2, 24);
  outline();
  if (foil) {
    // No foil from the painting under the text and the name
    ctx.fillStyle = "#000";
    ctx.fill();
    plate(ctx, NAME.x, NAME.y, NAME.w, NAME.h, NAME.cut);
    ctx.fill();
  } else {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 24;
    const paper = ctx.createLinearGradient(0, top, 0, bottom);
    paper.addColorStop(0, C.parchment);
    paper.addColorStop(1, C.parchmentDeep);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(120,86,36,0.16)";
    ctx.lineWidth = 1.3;
    rosette(ctx, W / 2, middle, 40, 420, 14, 16);
    const edge = ctx.createRadialGradient(W / 2, middle, 120, W / 2, middle, 560);
    edge.addColorStop(0, "rgba(240,230,205,0.9)");
    edge.addColorStop(0.55, "rgba(240,230,205,0.35)");
    edge.addColorStop(1, "rgba(150,108,48,0.28)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, top, W, bottom - top);
    ctx.restore();
    grain(ctx, 64, top, W - 128, bottom - top, 0.1);
  }
  outline();
  ctx.lineWidth = 5;
  ctx.strokeStyle = gold(pen, top, bottom);
  ctx.stroke();
  outline(13);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = foil ? "#777" : "rgba(110,76,28,0.75)";
  ctx.stroke();
}

function drawName(pen: Pen, { name, tint }: CardFace) {
  const { ctx, foil } = pen;
  const { x, y, w, h, cut } = NAME;
  plate(ctx, x, y, w, h, cut);
  if (!foil) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, mix(tint, "#000000", 0.35));
    g.addColorStop(0.5, mix(tint, "#000000", 0.62));
    g.addColorStop(1, mix(tint, "#000000", 0.78));
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(255,226,160,0.13)";
    ctx.lineWidth = 1.2;
    // From a point above the plate: where the lines meet, they make a dot
    rosette(ctx, W / 2, y - 180, 30, 640, 9, 14);
    ctx.restore();
    plate(ctx, x, y, w, h, cut);
  }
  ctx.strokeStyle = gold(pen, y, y + h);
  ctx.lineWidth = 4;
  ctx.stroke();
  const size = fit(ctx, name, pen.title(800), 54, W - 260);
  ctx.save();
  if (!foil) {
    ctx.shadowColor = "rgba(0,0,0,0.8)";
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = foil ? "#fff" : "#fdf0cf";
  ctx.fillText(name, W / 2, y + h / 2 + size * 0.34);
  ctx.restore();
}

/** Gold letters with a dark edge, on a painting */
export function goldText(ctx: Ctx, text: string, x: number, y: number, size: number, foil: boolean) {
  if (!foil) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = size * 0.16;
    ctx.shadowOffsetY = size * 0.03;
    ctx.strokeStyle = "#1a0e03";
    ctx.lineWidth = Math.max(3, size * 0.05);
    ctx.strokeText(text, x, y);
    ctx.restore();
  }
  ctx.fillStyle = foil ? "#fff" : metal(ctx, y - size * 0.72, y + size * 0.02);
  ctx.fillText(text, x, y);
}

function drawNumber({ ctx, foil, title }: Pen, { number, unit, columns }: CardFace) {
  if (number) {
    const size = fit(ctx, number, title(900), columns ? 270 : 330, W - 200);
    goldText(ctx, number, W / 2, columns ? 858 : unit ? 830 : 880, size, foil);
  }
  if (unit) goldText(ctx, unit, W / 2, 898, fit(ctx, unit, title(700), 52, W - 200), foil);
}

/** Twelve blades, the longest one in gold */
function drawMonths({ ctx, foil, title }: Pen, months: number[]) {
  const max = Math.max(...months, 1);
  const step = (W - 208) / 12;
  const width = step * 0.72;
  const base = 846;
  months.forEach((n, i) => {
    const height = n === 0 ? 5 : 16 + 454 * (n / max);
    const x = 104 + step * (i + 0.14);
    const top = base - height;
    const best = n === max;
    const tip = n === 0 ? 0 : Math.min(26, height * 0.5);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, top + tip);
    ctx.lineTo(x + width / 2, top);
    ctx.lineTo(x + width, top + tip);
    ctx.lineTo(x + width, base);
    ctx.closePath();
    if (foil) {
      ctx.fillStyle = best ? "#fff" : "#8a8a8a";
      ctx.fill();
      return;
    }
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = 16;
    const g = ctx.createLinearGradient(x, 0, x + width, 0);
    const faces = best
      ? ["#fff0c2", "#f0bd55", "#b9782a", "#e0a645"]
      : ["rgba(233,212,164,0.92)", "rgba(190,164,112,0.92)", "rgba(118,94,56,0.92)", "rgba(152,126,80,0.92)"];
    [0, 0.5, 0.5, 1].forEach((at, k) => g.addColorStop(at, faces[k]));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.font = title(700)(28);
    ctx.fillStyle = best ? "#ffe9ae" : "rgba(243,228,192,0.85)";
    ctx.fillText("JFMAMJJASOND"[i], x + width / 2, base + 40);
    if (best) {
      ctx.save();
      ctx.font = title(900)(46);
      ctx.shadowColor = "#000";
      ctx.shadowBlur = 14;
      ctx.fillText(String(n), x + width / 2, top - 18);
      ctx.restore();
    }
  });
}

/** One row of up to three, or two rows */
function drawPortraits(pen: Pen, portraits: Art[]) {
  const { ctx, foil } = pen;
  const n = portraits.length;
  const rows = n <= 3 ? [n] : n === 4 ? [2, 2] : [3, n - 3];
  const size = rows.length === 1 ? (n === 1 ? 460 : n === 2 ? 360 : 264) : 262;
  let i = 0;
  rows.forEach((count, row) => {
    const y = (rows.length === 1 ? 600 : 420) + row * 300;
    for (let k = 0; k < count; k++, i++) {
      const x = W / 2 + (k - (count - 1) / 2) * (size + 26);
      const circle = () => {
        ctx.beginPath();
        ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      };
      if (!foil) {
        ctx.save();
        circle();
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        ctx.shadowBlur = 26;
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.clip();
        drawArt(ctx, portraits[i], x - size / 2, y - size / 2, size, size);
        ctx.restore();
      }
      circle();
      ctx.strokeStyle = gold(pen, y - size / 2, y + size / 2);
      ctx.lineWidth = 7;
      ctx.stroke();
    }
  });
}

/** Three numbers and two lines on the year card */
function drawYear(
  { ctx, title, text }: Pen,
  { text: [line], flavor }: CardFace,
  columns: { value: string; label: string }[],
  top: number,
) {
  const width = (W - 180) / columns.length;
  columns.forEach(({ value, label }, i) => {
    const x = 90 + width * (i + 0.5);
    fit(ctx, value, title(900), 106, width - 24);
    ctx.fillStyle = C.ink;
    ctx.fillText(value, x, top + 138);
    ctx.font = title(700)(36);
    ctx.fillStyle = C.inkSoft;
    ctx.fillText(label, x, top + 182);
    if (i > 0) {
      ctx.fillStyle = "rgba(93,76,55,0.45)";
      ctx.fillRect(90 + width * i - 1, top + 66, 2, 114);
    }
  });
  ornament(ctx, W / 2, top + 212, 330, "rgba(110,76,28,0.8)");
  if (line) {
    ctx.fillStyle = C.ink;
    fit(ctx, line, text("600"), 48, W - 190);
    ctx.fillText(line, W / 2, top + 264);
  }
  if (flavor) {
    ctx.fillStyle = C.inkSoft;
    fit(ctx, flavor, text("italic 500"), 43, W - 190);
    ctx.fillText(flavor, W / 2, top + 318);
  }
}

/** Rules and flavor text, as large as they fit */
function drawRules({ ctx, text }: Pen, face: CardFace, { top, bottom }: { top: number; bottom: number }) {
  const room = bottom - top - (face.rarity ? 84 : 60);
  const width = W - 230;
  for (let size = 60; size > 32; size -= 2) {
    const small = Math.round(size * 0.8);
    const rules = { plain: text("600")(size), bold: text("800")(size) };
    const italic = { plain: text("italic 500")(small), bold: text("italic 500")(small) };
    const main = face.text.flatMap((t) => richLines(ctx, t, width, rules));
    const flavor = face.flavor ? richLines(ctx, face.flavor, width, italic) : [];
    const gap = flavor.length ? size : 0;
    const height = main.length * size * 1.1 + gap + flavor.length * small * 1.1;
    if (height > room && size > 34) continue;

    let y = (top + bottom) / 2 - (face.rarity ? 10 : 0) - height / 2 + size * 0.84;
    ctx.fillStyle = C.ink;
    for (const line of main) {
      drawRich(ctx, line, W / 2, y, rules);
      y += size * 1.1;
    }
    if (flavor.length) {
      ornament(ctx, W / 2, y - size * 0.84 + gap * 0.42, 300, "rgba(110,76,28,0.8)");
      y += gap - size * 0.84 + small * 0.8;
      ctx.fillStyle = C.inkSoft;
      for (const line of flavor) {
        drawRich(ctx, line, W / 2, y, italic);
        y += small * 1.1;
      }
    }
    return;
  }
}

/** The hero's name between painting and text */
function drawRibbon(pen: Pen, name: string, tint: string, y: number) {
  const { ctx, foil } = pen;
  const size = fit(ctx, name, pen.title(800), 44, W - 300);
  const w = Math.min(ctx.measureText(name).width + 110, W - 180);
  plate(ctx, W / 2 - w / 2, y, w, 68, 14);
  ctx.fillStyle = foil ? "#000" : mix(tint, "#000000", 0.62);
  ctx.fill();
  ctx.strokeStyle = gold(pen, y, y + 68);
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = foil ? "#fff" : "#fdf0cf";
  ctx.fillText(name, W / 2, y + 34 + size * 0.34);
}

function drawRarity(pen: Pen, rarity: Rarity, y: number) {
  const { ctx, foil } = pen;
  const color = RARITY_COLOR[rarity];
  const h = 56;
  ctx.font = pen.title(800)(34);
  const w = ctx.measureText(rarity).width + 150;
  plate(ctx, W / 2 - w / 2, y, w, h, 12);
  if (foil) ctx.fillStyle = "#000";
  else {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, mix(color, "#120a04", 0.5));
    g.addColorStop(1, mix(color, "#120a04", 0.76));
    ctx.fillStyle = g;
  }
  ctx.fill();
  ctx.strokeStyle = gold(pen, y, y + h);
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = foil ? "#fff" : "#fff3d6";
  ctx.fillText(rarity, W / 2, y + h / 2 + 12);
  for (const side of [-1, 1]) drawGem(ctx, W / 2 + side * (w / 2 - 36), y + h / 2, 12, foil ? "#fff" : color, foil);
}

/** A cut stone in the color of the rarity */
function drawGem(ctx: Ctx, x: number, y: number, r: number, color: string, foil: boolean) {
  const facet = (points: [number, number][], fill: string) => {
    ctx.beginPath();
    for (const [dx, dy] of points) ctx.lineTo(x + dx * r * 0.8, y + dy * r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  facet(
    [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ],
    color,
  );
  if (foil) return;
  facet(
    [
      [0, -1],
      [-1, 0],
      [0, 0],
    ],
    "rgba(255,255,255,0.6)",
  );
  facet(
    [
      [0, 1],
      [1, 0],
      [0, 0],
    ],
    "rgba(0,0,0,0.3)",
  );
}

function drawFoot(pen: Pen, { type, serial }: CardFace) {
  const { ctx, foil } = pen;
  fit(ctx, type, pen.title(800), 42, 540);
  ctx.fillStyle = gold(pen, 1332, 1368);
  ctx.fillText(type, W / 2, 1372);
  if (foil) return;
  ctx.fillStyle = "rgba(240,222,178,0.8)";
  ctx.font = pen.text("500")(31);
  ctx.textAlign = "left";
  ctx.fillText(serial, 58, 1370);
  ctx.textAlign = "right";
  ctx.fillText("fabstats.net", W - 58, 1370);
}
