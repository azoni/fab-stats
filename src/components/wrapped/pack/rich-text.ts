import type { Ctx } from "./canvas";

/** Rules text on a canvas: **keywords** are bold, and lines are about equally long. */

interface Word {
  text: string;
  bold: boolean;
  width: number;
}

export interface RichFont {
  plain: string;
  bold: string;
}

/** A full stop after a keyword belongs to it. */
const sticks = (text: string) => /^[.,:;!?]/.test(text);

function measure(ctx: Ctx, text: string, font: RichFont): { words: Word[]; space: number } {
  const words = text.split("**").flatMap((part, i) => {
    ctx.font = i % 2 ? font.bold : font.plain;
    return part
      .split(" ")
      .filter(Boolean)
      .map((w) => ({ text: w, bold: i % 2 === 1, width: ctx.measureText(w).width }));
  });
  ctx.font = font.plain;
  return { words, space: ctx.measureText(" ").width };
}

function wrapWords(words: Word[], space: number, width: number): Word[][] {
  const lines: Word[][] = [[]];
  let used = 0;
  for (const w of words) {
    const gap = sticks(w.text) ? 0 : space;
    if (used > 0 && used + gap + w.width > width) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1].push(w);
    used += (used > 0 ? gap : 0) + w.width;
  }
  return lines;
}

/** The narrowest text with as many lines as the full width gives, so no word is left alone on the last one */
export function richLines(ctx: Ctx, text: string, width: number, font: RichFont): Word[][] {
  const { words, space } = measure(ctx, text, font);
  let result = wrapWords(words, space, width);
  if (result.length < 2) return result;
  const { length } = result;
  for (let w = width - 20; w > width * 0.5; w -= 20) {
    const next = wrapWords(words, space, w);
    if (next.length > length) break;
    result = next;
  }
  return result;
}

/** One line, centered on x */
export function drawRich(ctx: Ctx, line: Word[], x: number, y: number, font: RichFont) {
  ctx.font = font.plain;
  const space = ctx.measureText(" ").width;
  const gaps = line.map((w, i) => (i === 0 || sticks(w.text) ? 0 : space));
  let at = x - line.reduce((n, w, i) => n + gaps[i] + w.width, 0) / 2;
  ctx.textAlign = "left";
  line.forEach((w, i) => {
    at += gaps[i];
    ctx.font = w.bold ? font.bold : font.plain;
    ctx.fillText(w.text, at, y);
    at += w.width;
  });
  ctx.textAlign = "center";
}
