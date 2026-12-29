/** Draws the wrapper of the pack, and the back that all its cards have. */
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
import { CARD_H, CARD_W } from "./draw-card";

export const PACK_W = 1000;
export const PACK_H = 1640;
/** The sealed ends, top and bottom */
const CRIMP = 104;

export interface PackFace {
  year: string;
  name?: string;
  contents: string;
  art: Art | null;
  tint: string;
}

/** The FaB Stats mark: a card with a red, a yellow and a blue bar */
function drawMark(ctx: Ctx, x: number, y: number, h: number, foil: boolean) {
  const u = h / 20;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2 * u;
  ctx.strokeStyle = foil ? "#fff" : C.gold;
  roundRect(ctx, -7 * u, -10 * u, 14 * u, 20 * u, 2 * u);
  ctx.stroke();
  if (!foil) {
    ctx.fillStyle = "#E53935";
    ctx.fillRect(-4.5 * u, 1 * u, 2 * u, 3 * u);
    ctx.fillStyle = "#FBC02D";
    ctx.fillRect(-1 * u, -2 * u, 2 * u, 6 * u);
    ctx.fillStyle = "#1E88E5";
    ctx.fillRect(2.5 * u, -6 * u, 2 * u, 10 * u);
  }
  ctx.restore();
}

/** Fine lines in the plain parts above and below the painting */
function drawLines(ctx: Ctx) {
  ctx.lineWidth = 2.2;
  for (const [y, top, bottom] of [
    [250, CRIMP, 430],
    [1440, 1240, PACK_H - CRIMP],
  ]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, PACK_W, bottom - top);
    ctx.clip();
    rosette(ctx, PACK_W / 2, y, 150, 640, 16, 11);
    ctx.restore();
  }
}

/** The front of the wrapper */
export function drawPack(
  face: PackFace,
  fonts: Fonts,
  { scale = 1, foil = false }: DrawOptions = {},
): HTMLCanvasElement {
  const [c, ctx] = canvas(PACK_W * scale, PACK_H * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  const [W, H] = [PACK_W, PACK_H];
  const title = (weight: number) => (size: number) => `${weight} ${size}px ${fonts.title}`;
  const gold = (y0: number, y1: number) => (foil ? "#fff" : metal(ctx, y0, y1));
  const dark = mix(face.tint, "#000000", 0.72);

  ctx.fillStyle = foil ? "#000" : dark;
  ctx.fillRect(0, 0, W, H);
  if (foil) {
    ctx.strokeStyle = "rgba(255,255,255,0.24)";
    drawLines(ctx);
  } else {
    if (face.art) drawArt(ctx, face.art, 0, 330, W, 1000);
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(330 / H, dark);
    fade.addColorStop(470 / H, `${dark}00`);
    fade.addColorStop(860 / H, `${dark}00`);
    fade.addColorStop(1180 / H, `${dark}f2`);
    fade.addColorStop(1, dark);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,214,140,0.11)";
    drawLines(ctx);
    grain(ctx, 0, 0, W, H, 0.12);
  }

  // Who made it
  drawMark(ctx, W / 2, 222, 122, foil);
  ctx.font = title(800)(62);
  ctx.fillStyle = gold(318, 366);
  ctx.fillText("FaB Stats", W / 2, 364);

  // The set
  const large = (text: string, size: number, y: number) => {
    ctx.font = title(900)(size);
    if (!foil) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.8)";
      ctx.shadowBlur = size * 0.14;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#170c03";
      ctx.lineWidth = size * 0.05;
      ctx.strokeText(text, W / 2, y);
      ctx.restore();
    }
    ctx.fillStyle = gold(y - size * 0.72, y);
    ctx.fillText(text, W / 2, y);
  };
  large(face.year, 318, 1140);
  large("Wrapped", 154, 1278);

  // Whose it is
  if (face.name) {
    const size = fit(ctx, face.name, title(800), 58, 640);
    const w = Math.max(360, ctx.measureText(face.name).width + 130);
    plate(ctx, W / 2 - w / 2, 1322, w, 92, 18);
    if (!foil) {
      ctx.fillStyle = mix(face.tint, "#000000", 0.5);
      ctx.fill();
    }
    ctx.strokeStyle = gold(1322, 1414);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = foil ? "#fff" : "#fdf0cf";
    ctx.fillText(face.name, W / 2, 1368 + size * 0.34);
  }
  if (!foil) {
    ctx.fillStyle = "rgba(250,234,196,0.95)";
    ctx.font = `600 46px ${fonts.text}`;
    ctx.fillText(face.contents, W / 2, 1484);
  }

  for (const y of [0, H - CRIMP]) {
    if (foil) ctx.fillStyle = "#fff";
    else {
      const g = ctx.createLinearGradient(0, y, 0, y + CRIMP);
      g.addColorStop(0, "#c9b07a");
      g.addColorStop(0.5, "#8c7443");
      g.addColorStop(1, "#b79c62");
      ctx.fillStyle = g;
    }
    ctx.fillRect(0, y, W, CRIMP);
  }
  ctx.fillStyle = gold(CRIMP, CRIMP + 14);
  ctx.fillRect(0, CRIMP + 16, W, 5);
  ctx.fillRect(0, H - CRIMP - 21, W, 5);
  return c;
}

export function drawBack(year: string, fonts: Fonts, { scale = 1, foil = false }: DrawOptions = {}): HTMLCanvasElement {
  const [W, H] = [CARD_W, CARD_H];
  const [c, ctx] = canvas(W * scale, H * scale);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  ctx.fillStyle = foil ? "#000" : C.black;
  ctx.fillRect(0, 0, W, H);
  if (!foil) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 860);
    g.addColorStop(0, "#5a1a16");
    g.addColorStop(0.5, "#33100e");
    g.addColorStop(1, "#140807");
    roundRect(ctx, 40, 40, W - 80, H - 80, 30);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.save();
  roundRect(ctx, 48, 48, W - 96, H - 96, 24);
  ctx.clip();
  ctx.strokeStyle = foil ? "#fff" : C.gold;
  ctx.lineWidth = 2;
  ctx.globalAlpha = foil ? 0.8 : 0.5;
  rosette(ctx, W / 2, H / 2, 250, 470, 24, 24);
  ctx.globalAlpha = foil ? 0.55 : 0.24;
  rosette(ctx, W / 2, H / 2, 470, 900, 36, 20);
  ctx.restore();
  ctx.strokeStyle = foil ? "#fff" : metal(ctx, 40, H - 40);
  ctx.lineWidth = 6;
  roundRect(ctx, 40, 40, W - 80, H - 80, 30);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRect(ctx, 58, 58, W - 116, H - 116, 18);
  ctx.stroke();

  // Medallion
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 236, 0, Math.PI * 2);
  ctx.fillStyle = foil ? "#000" : "#160b08";
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 218, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();
  drawMark(ctx, W / 2, H / 2 - 34, 210, foil);
  ctx.font = `800 58px ${fonts.title}`;
  ctx.fillStyle = foil ? "#fff" : metal(ctx, H / 2 + 100, H / 2 + 156);
  ctx.fillText(year, W / 2, H / 2 + 146);
  if (!foil) ornament(ctx, W / 2, H / 2 + 172, 170, "rgba(240,189,85,0.7)");
  return c;
}
