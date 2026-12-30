/**
 * The pack without 3D: for browsers without a graphics card, and for people who asked their
 * device for less motion. The same cards, laid down one after the other.
 */
import { canvas, roundRect, type Ctx } from "./canvas";
import type { CardAssets, Insets, OnStage, PackView, Stage, WrapperAssets } from "./view";

const FADE_MS = 220;

/** What cold foil looks like when nothing moves: light in fans around its middle, one warm, one cool */
export function withSheen(card: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = card;
  const [light, g] = canvas(w, h);
  // Browsers from before 2023 don't know it. Then it's an ordinary card.
  const fans = g.createConicGradient?.(0.4, w / 2, h * 0.36);
  if (!fans) return card;
  for (const [at, color] of [
    [0, "0,0,0,0.5"],
    [0.1, "255,238,205,1"],
    [0.19, "60,30,70,0.5"],
    [0.36, "0,0,0,0.55"],
    [0.47, "205,228,255,0.9"],
    [0.55, "20,50,60,0.5"],
    [0.63, "255,232,190,0.8"],
    [0.74, "0,0,0,0.5"],
    [0.88, "210,225,255,0.6"],
    [1, "0,0,0,0.5"],
  ] as const)
    fans.addColorStop(at, `rgba(${color})`);
  g.fillStyle = fans;
  g.fillRect(0, 0, w, h);
  // Only on the painting
  g.globalCompositeOperation = "destination-in";
  const painting = g.createLinearGradient(0, h * 0.4, 0, h * 0.66);
  painting.addColorStop(0, "#000");
  painting.addColorStop(1, "transparent");
  g.fillStyle = painting;
  g.fillRect(0, 0, w, h);

  const ctx = card.getContext("2d")!;
  ctx.save();
  ctx.resetTransform();
  ctx.globalCompositeOperation = "soft-light";
  ctx.drawImage(light, 0, 0);
  ctx.restore();
  return card;
}

/** Film shines where it bulges. */
export function shine(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const light = ctx.createLinearGradient(x, 0, x + w, 0);
  for (const [at, color] of [
    [0, "0,0,0,0.35"],
    [0.16, "255,255,255,0.10"],
    [0.34, "255,255,255,0"],
    [0.7, "0,0,0,0"],
    [1, "0,0,0,0.4"],
  ] as const)
    light.addColorStop(at, `rgba(${color})`);
  ctx.fillStyle = light;
  ctx.fillRect(x, y, w, h);
}

export class FlatPack implements PackView {
  stage: Stage = "sealed";
  index = 0;
  private readonly ctx: Ctx;
  private readonly front: HTMLCanvasElement;
  private back?: HTMLCanvasElement;
  private readonly cards: { face: HTMLCanvasElement; backdrop: HTMLCanvasElement }[] = [];
  private size = { w: 1, h: 1, ratio: 1 };
  private readonly insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  private raf = 0;

  constructor(
    element: HTMLCanvasElement,
    private readonly wrapper: WrapperAssets,
    private readonly onStage: OnStage = () => {},
  ) {
    this.ctx = element.getContext("2d")!;
    this.front = wrapper.flat();
  }

  addCard(card: CardAssets, last: boolean) {
    this.cards.push({ face: last ? withSheen(card.flat()) : card.flat(), backdrop: card.backdrop });
  }

  changeCard(i: number, card: CardAssets) {
    const last = i === this.cards.length - 1;
    this.cards[i] = { face: last ? withSheen(card.flat()) : card.flat(), backdrop: card.backdrop };
    this.paint();
  }

  resize(w: number, h: number, ratio: number, insets?: Partial<Insets>) {
    this.size = { w, h, ratio };
    Object.assign(this.insets, insets);
    this.ctx.canvas.width = w * ratio;
    this.ctx.canvas.height = h * ratio;
    this.paint();
  }

  setInsets(insets: Partial<Insets>) {
    Object.assign(this.insets, insets);
    this.paint();
  }

  open() {
    if (this.stage === "sealed") this.go(this.cards.length > 1 ? "cards" : "last");
  }

  next() {
    if (this.stage !== "cards") return;
    this.index++;
    this.go(this.index === this.cards.length - 1 ? "last" : "cards");
  }

  prev() {
    if (this.index === 0 || (this.stage !== "cards" && this.stage !== "last")) return;
    this.index--;
    this.go("cards");
  }

  reveal() {
    if (this.stage === "last") this.go("done");
  }

  seal() {
    this.index = 0;
    this.go("sealed");
  }

  skipTo(i: number) {
    this.index = i;
    this.go(i === this.cards.length - 1 ? "done" : "cards");
  }

  async picture(w: number, h: number, insets: Insets): Promise<HTMLCanvasElement> {
    const [c, ctx] = canvas(w, h);
    this.draw(ctx, w, h, insets, this.cards.length - 1, "done");
    return c;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }

  private go(stage: Stage) {
    const [before, b] = canvas(this.ctx.canvas.width, this.ctx.canvas.height);
    b.drawImage(this.ctx.canvas, 0, 0);
    this.stage = stage;
    this.onStage(stage, this.index);
    cancelAnimationFrame(this.raf);
    const start = performance.now();
    const step = (now: number) => {
      const rest = 1 - Math.min(Math.max(now - start, 0) / FADE_MS, 1);
      this.paint();
      this.ctx.globalAlpha = rest;
      if (rest > 0) {
        this.ctx.drawImage(before, 0, 0);
        this.raf = requestAnimationFrame(step);
      }
      this.ctx.globalAlpha = 1;
    };
    this.raf = requestAnimationFrame(step);
  }

  private paint() {
    const { w, h, ratio } = this.size;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw(this.ctx, w, h, this.insets, this.index, this.stage);
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private draw(ctx: Ctx, w: number, h: number, insets: Insets, index: number, stage: Stage) {
    const card = this.cards[index];
    const sealed = stage === "sealed" || !card;
    const image = sealed ? this.front : stage === "last" ? (this.back ??= this.wrapper.back()) : card.face;
    const backdrop = sealed ? this.wrapper.backdrop : card.backdrop;

    // A dark wall, with a pool of light in the colors of the painting
    const cover = Math.max(w, h) * 1.1;
    ctx.fillStyle = "#050403";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop, (w - cover) / 2, (h - cover) / 2, cover, cover);
    const dark = ctx.createRadialGradient(w / 2, h * 0.47, 0, w / 2, h * 0.47, Math.hypot(w, h) * 0.56);
    dark.addColorStop(0, "rgba(5,4,3,0.62)");
    dark.addColorStop(1, "rgba(5,4,3,0.97)");
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);

    const free = { w: Math.max(w - insets.left - insets.right, 80), h: Math.max(h - insets.top - insets.bottom, 80) };
    const scale = Math.min((free.w * 0.86) / image.width, (free.h * 0.9) / image.height);
    const [iw, ih] = [image.width * scale, image.height * scale];
    const [x, y] = [insets.left + (free.w - iw) / 2, insets.top + (free.h - ih) / 2];
    ctx.save();
    roundRect(ctx, x, y, iw, ih, sealed ? 3 : iw * 0.054);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.7)";
    ctx.shadowBlur = iw * 0.09;
    ctx.shadowOffsetY = iw * 0.03;
    ctx.fill();
    ctx.restore();
    ctx.clip();
    ctx.drawImage(image, x, y, iw, ih);
    if (sealed) shine(ctx, x, y, iw, ih);
    ctx.restore();
  }
}
