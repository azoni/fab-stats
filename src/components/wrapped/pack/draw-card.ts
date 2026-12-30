/**
 * Draws the cards of the Wrapped pack: once flat, with everything on it, and once as printing plates,
 * one color for every ink. In 3D the plates become gold and ivory on top of the painting.
 */
import type { Rarity, WrappedCard } from "@/lib/wrapped-cards";
import { balance, C, canvas, fit, gold, roundRect, type Ctx, type Fonts } from "./canvas";
import { near, PAINTED, type Picture } from "./picture";

export const CARD_W = 1000;
export const CARD_H = 1400;
const [W, H] = [CARD_W, CARD_H];

const RARITY_COLOR: Record<Rarity, string> = {
  Rare: "#4a8ee0",
  "Super Rare": "#9a62e0",
  Majestic: "#e0403a",
  Legendary: "#f2a530",
  Fabled: "#dfe6ff",
};

/** The thin gold frame: how far from the edge, and how round */
export const FRAME = { inset: 34, r: 24, line: 3 };
/** The stone that interrupts it at the foot */
export const GEM = { x: W / 2, y: H - FRAME.inset, r: 19 };

/** A card with everything it's drawn with */
export interface CardFace extends Pick<
  WrappedCard,
  "id" | "name" | "number" | "text" | "flavor" | "rarity" | "months" | "columns" | "type" | "honor"
> {
  picture: Picture;
  /** The small print at the foot */
  serial: string;
}

export type Ink = "gold" | "behind" | "ivory" | "bone";

export interface Press {
  ctx: Ctx;
  fonts: Fonts;
  ink(ink: Ink, top: number, bottom: number): string | CanvasGradient;
}

/** One color for every ink: gold is red, and green behind whoever stands in front. Ivory is blue. In
 *  gold, the blue tells how far up in its line it is: stamped letters are round like a barrel. */
const PLATES: Record<Ink, [top: string, bottom: string]> = {
  gold: ["#f0f", "#f00"],
  behind: ["#0ff", "#0f0"],
  ivory: ["#00f", "#00f"],
  bone: ["#0000a2", "#0000a2"],
};

export const inColor = (ctx: Ctx, fonts: Fonts): Press => ({
  ctx,
  fonts,
  ink: (ink, top, bottom) => (ink === "ivory" ? C.ivory : ink === "bone" ? C.bone : gold(ctx, top, bottom)),
});

export function asPlates(ctx: Ctx, fonts: Fonts): Press {
  ctx.globalCompositeOperation = "lighter";
  return {
    ctx,
    fonts,
    ink(ink, y0, y1) {
      const [top, bottom] = PLATES[ink];
      if (top === bottom) return top;
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, top);
      g.addColorStop(1, bottom);
      return g;
    },
  };
}

/** Where the painting ends and the ink begins. The curve is the one in the shader. */
const FADE: Partial<Record<CardFace["id"], [number, number]>> = { year: [600, 1010], calendar: [630, 980] };
export function fadeOf({ id, picture: { place } }: CardFace): [number, number] {
  const [from, to] = FADE[id] ?? [660, 1080];
  // Not every painting is that high
  const early = Math.max(to - (place.y + place.h), 0);
  return [from - early, to - early];
}

function drawFade(ctx: Ctx, [from, to]: [number, number], bottom: number) {
  const g = ctx.createLinearGradient(0, from, 0, to);
  for (let t = 0; t <= 1.001; t += 0.1)
    g.addColorStop(Math.min(t, 1), `rgba(7,6,5,${1 - (1 - Math.min(t, 1)) ** 1.7})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, from, W, bottom - from);
}

export const title =
  ({ fonts }: Press) =>
  (size: number) =>
    `700 ${size}px ${fonts.title}`;
const text =
  ({ fonts }: Press) =>
  (size: number) =>
    `500 ${size}px ${fonts.text}`;
const italic =
  ({ fonts }: Press) =>
  (size: number) =>
    `italic 500 ${size}px ${fonts.text}`;

interface Line {
  size: number;
  y: number;
  x?: number;
  width?: number;
  ink: Ink;
}

/** One line, as large as it fits */
export function write(
  press: Press,
  words: string,
  font: (size: number) => string,
  { size, y, x = W / 2, width = 840, ink }: Line,
) {
  const { ctx } = press;
  const s = fit(ctx, words, font, size, width);
  ctx.fillStyle = press.ink(ink, y - s * 0.68, y + s * 0.02);
  ctx.fillText(words, x, y);
}

/** Where the large number of a card stands, and how large it can be */
const NUMBERS: Partial<
  Record<CardFace["id"], { x?: number; top?: number; base?: number; size: number; width: number; caps?: boolean }>
> = {
  grind: { top: 96, size: 440, width: 800 },
  hero: { base: 948, size: 330, width: 720 },
  streak: { x: 556, top: 76, size: 780, width: 800 },
  rival: { top: 104, size: 440, width: 830 },
  home: { top: 84, size: 560, width: 800 },
  cut: { x: 492, top: 92, size: 800, width: 560 },
  // Capitals: a head hides the lower edge of the letters, and "p" and "y" would lose what they are known by
  big: { top: 84, size: 430, width: 860, caps: true },
  year: { top: 80, size: 900, width: 890 },
};

function printNumber(press: Press, { id, number }: CardFace, part: "behind" | "gold") {
  const at = NUMBERS[id];
  if (!number || !at || (part === "gold") !== (at.base !== undefined)) return;
  const { ctx } = press;
  const word = at.caps ? number.toUpperCase() : number;
  const size = fit(ctx, word, title(press), at.size, at.width);
  // Counted from the ink itself: digits are of different heights
  const { actualBoundingBoxAscent: up } = ctx.measureText(word);
  const y = at.base ?? at.top! + up;
  ctx.fillStyle = press.ink(part, y - up, y + size * 0.01);
  ctx.fillText(word, at.x ?? W / 2, y);
}

/** Where a pillar stands: the first one's middle, the way to the next, and the ground */
const PILLARS = { x: 118, step: 69.5, w: 46, ground: 790, high: 560 };

/** Twelve pillars, the highest one with its number */
function printPillars(press: Press, months: number[]) {
  const { ctx } = press;
  const max = Math.max(...months, 1);
  const { x, step, w, ground, high } = PILLARS;
  months.forEach((n, i) => {
    const h = n === 0 ? 5 : 22 + (high - 22) * (n / max);
    const [mid, top] = [x + step * i, ground - h];
    const best = n === max;
    const tip = n === 0 ? 0 : Math.min(17, h * 0.4);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(mid, ground);
      ctx.lineTo(mid, top);
      ctx.lineTo(mid + (side * w) / 2, top + tip);
      ctx.lineTo(mid + (side * w) / 2, ground);
      ctx.closePath();
      ctx.save();
      // One side in the light, and the ordinary months like tinted glass
      ctx.globalAlpha = (best ? 1 : 0.78) * (side < 0 ? 1 : 0.72);
      ctx.fillStyle = press.ink("behind", top, ground);
      ctx.fill();
      ctx.restore();
    }
    if (best) {
      const half = 40;
      write(press, String(n), title(press), {
        size: 74,
        x: Math.min(Math.max(mid, 90 + half), W - 90 - half),
        y: top - 22,
        width: 160,
        ink: "behind",
      });
    }
  });
}

/** The wreath of a winner: two branches of laurel, open at the top */
const WREATH = { x: W / 2, y: 610, r: 372, from: 0.98, to: 0.2, leaves: 13, long: 104 };

function printWreath(press: Press) {
  const { ctx } = press;
  const { x, y, r, from, to, leaves, long } = WREATH;
  /** From the foot of a branch, 0, to its tip, 1. The angle is counted from straight up. */
  const at = (t: number) => Math.PI * (from + (to - from) * t);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side, 1);
    ctx.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) ctx.lineTo(Math.sin(at(t)) * r, -Math.cos(at(t)) * r);
    ctx.lineWidth = 7;
    ctx.strokeStyle = press.ink("behind", -r, r);
    ctx.stroke();
    for (let i = 0; i <= leaves; i++) {
      const t = i / leaves;
      const a = at(t);
      // Smaller towards the tip, and the last one points the way
      const size = long * (1 - 0.35 * t);
      for (const lean of i === leaves ? [0] : [-0.5, 0.5]) {
        ctx.save();
        ctx.translate(Math.sin(a) * r, -Math.cos(a) * r);
        ctx.rotate(a - Math.PI / 2 + lean);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(size * 0.42, -size * 0.34, size, 0);
        ctx.quadraticCurveTo(size * 0.42, size * 0.34, 0, 0);
        ctx.fillStyle = press.ink("behind", -size * 0.17, size * 0.17);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

/** What stands behind the hero */
function printBehind(press: Press, face: CardFace) {
  press.ctx.textAlign = "center";
  if (face.id === "big" && face.honor?.result === "champion") printWreath(press);
  if (face.months) printPillars(press, face.months);
  else printNumber(press, face, "behind");
}

/** What lies on top of everything */
function printFront(press: Press, face: CardFace) {
  const { ctx } = press;
  ctx.textAlign = "center";
  if (face.columns) printYear(press, face, face.columns);
  else {
    printNumber(press, face, "gold");
    if (face.months)
      face.months.forEach((_, i) =>
        write(press, "JFMAMJJASOND"[i], title(press), {
          size: 30,
          x: PILLARS.x + PILLARS.step * i,
          y: PILLARS.ground + 60,
          ink: "ivory",
        }),
      );
    printText(press, face);
  }
  printFoot(press, face);
}

/** From the foot upwards, so the last line is always at the same height */
function printText(press: Press, { name, text: words, flavor }: CardFace) {
  const { ctx } = press;
  let y = 1252;
  const block = (words: string, font: (size: number) => string, size: number, ink: Ink, leading: number) => {
    // A little smaller, if it fits one line then. Two at most: before a third one, it gets smaller again.
    let s = fit(ctx, words, font, size, 836);
    let rows = [words];
    if (s < size * 0.84) {
      s = size + 2;
      do {
        s -= 2;
        ctx.font = font(s);
        rows = balance(ctx, words, 836);
      } while (rows.length > 2 && s > size * 0.6);
    }
    for (const row of rows.reverse()) {
      write(press, row, font, { size: s, y, ink });
      y -= s * leading;
    }
  };
  if (flavor) {
    block(flavor, italic(press), 40, "bone", 1.12);
    y -= 20;
  }
  if (words) block(words, text(press), 50, "ivory", 1.12);
  write(press, name, title(press), { size: 98, y: y - 26, width: 850, ink: "gold" });
}

function printYear(
  press: Press,
  { name, type = "", flavor, honor }: CardFace,
  columns: { value: string; label: string }[],
) {
  const { ctx } = press;
  fit(ctx, name, title(press), 146, 820);
  // A g or a y would touch the line below
  const low = Math.max(ctx.measureText(name).actualBoundingBoxDescent - 16, 0);
  write(press, name, title(press), { size: 146, y: 970 - low, width: 820, ink: "gold" });
  write(press, type, title(press), { size: 50, y: 1040, ink: "ivory" });
  columns.forEach(({ value, label }, i) => {
    const x = 212 + i * 288;
    write(press, value, title(press), { size: 94, y: 1168, x, width: 268, ink: "ivory" });
    write(press, label, text(press), { size: 34, y: 1210, x, width: 268, ink: "bone" });
  });
  if (!flavor) return;
  if (honor) write(press, flavor, title(press), { size: 46, y: 1281, width: 790, ink: "gold" });
  else write(press, flavor, italic(press), { size: 38, y: 1280, ink: "bone" });
}

function printFoot(press: Press, { serial, rarity }: CardFace) {
  const { ctx } = press;
  if (rarity) write(press, rarity, title(press), { size: 30, y: 1332, ink: "gold" });
  ctx.textAlign = "left";
  write(press, serial, text(press), { size: 28, y: 1332, x: 74, ink: "bone" });
  ctx.textAlign = "right";
  write(press, "fabstats.net", text(press), { size: 28, y: 1332, x: W - 74, ink: "bone" });
  ctx.textAlign = "center";
}

function strokeFrame(ctx: Ctx) {
  const { inset, r, line } = FRAME;
  roundRect(ctx, inset, inset, W - inset * 2, H - inset * 2, r);
  ctx.strokeStyle = gold(ctx, inset, H - inset);
  ctx.lineWidth = line;
  ctx.stroke();
}

/** A cut stone in the color of the rarity */
function drawGem(ctx: Ctx, color: string) {
  const { x, y, r } = GEM;
  const facet = (points: [number, number][], fill: string) => {
    ctx.beginPath();
    for (const [dx, dy] of points) ctx.lineTo(x + dx * r * 0.8, y + dy * r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const [up, right, down, left, mid]: [number, number][] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, 0],
  ];
  facet(
    [
      [0, -1.7],
      [1.7, 0],
      [0, 1.7],
      [-1.7, 0],
    ],
    C.ink,
  );
  facet([up, right, down, left], color);
  facet([up, left, mid], "rgba(255,255,255,0.6)");
  facet([down, right, mid], "rgba(0,0,0,0.35)");
}

/** The whole card, for places without 3D */
export function drawCard(face: CardFace, fonts: Fonts, scale = 1): HTMLCanvasElement {
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  const { picture } = face;
  const press = inColor(ctx, fonts);
  const front = near(picture);
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(picture.art, 0, 0, W, PAINTED);
  const shade = ctx.createLinearGradient(0, 0, 0, 340);
  shade.addColorStop(0, "rgba(7,6,5,0.4)");
  shade.addColorStop(1, "rgba(7,6,5,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, 340);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 34 * scale;
  ctx.shadowOffsetY = 8 * scale;
  printBehind(press, face);
  ctx.restore();
  strokeFrame(ctx);
  if (front) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 34 * scale;
    ctx.drawImage(front, 0, 0, W, PAINTED);
    ctx.restore();
  }
  drawFade(ctx, fadeOf(face), H);
  // Down here nobody stands in front of the frame any more
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 900, W, H - 900);
  ctx.clip();
  strokeFrame(ctx);
  ctx.restore();
  printFront(press, face);
  if (face.rarity) drawGem(ctx, RARITY_COLOR[face.rarity]);
  return c;
}

/** The print alone, one color for every ink */
export function drawPlates(face: CardFace, fonts: Fonts, scale = 1): HTMLCanvasElement {
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const press = asPlates(ctx, fonts);
  printBehind(press, face);
  printFront(press, face);
  return c;
}
