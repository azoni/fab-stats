/**
 * The pack without 3D: for browsers without a graphics card, and for people who asked their
 * device for less motion. The same cards, laid down one after the other.
 */
import { canvas, roundRect, type Ctx } from "./canvas";
import type { CardAssets, Insets, OnStage, PackView, Side, Stage, WrapperAssets } from "./view";

const FADE_MS = 220;

/** What cold foil looks like when nothing moves: a rainbow in the painting, and the engraved lines. */
export function withFoil({ front, foil }: Side): HTMLCanvasElement {
  const { width: w, height: h } = front;
  const [result, ctx] = canvas(w, h);
  ctx.drawImage(front, 0, 0);

  // Red says how much metal there is, green where the lines are
  const [source, s] = canvas(foil.width, foil.height);
  s.drawImage(foil, 0, 0);
  const pixels = s.getImageData(0, 0, foil.width, foil.height);
  const layer = (alpha: (r: number, g: number) => number, paint: (g: Ctx) => void, blend: GlobalCompositeOperation) => {
    const mask = s.createImageData(foil.width, foil.height);
    for (let i = 0; i < pixels.data.length; i += 4) mask.data[i + 3] = alpha(pixels.data[i], pixels.data[i + 1]);
    s.putImageData(mask, 0, 0);
    const [c, g] = canvas(w, h);
    paint(g);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(source, 0, 0, w, h);
    ctx.globalCompositeOperation = blend;
    ctx.drawImage(c, 0, 0);
  };
  const slope = (g: Ctx, colors: string[]) => {
    const gradient = g.createLinearGradient(0, 0, w, h * 0.75);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
  };
  layer(
    (r) => (r > 40 && r < 180 ? 105 : 0),
    (g) => slope(g, ["#ff8a5c", "#ffd86b", "#8dffb0", "#6bc8ff", "#b98bff", "#ff8ac0", "#ffd86b"]),
    "soft-light",
  );
  layer(
    (r, green) => (r < 180 ? green * 0.42 : 0),
    (g) => slope(g, ["#ffffff20", "#fff4d0", "#ffffff30", "#cfe6ff", "#ffffff20", "#ffe6f4"]),
    "screen",
  );
  return result;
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
  }

  addCard(card: CardAssets, last: boolean) {
    this.cards.push({ face: last ? withFoil(card) : card.front, backdrop: card.backdrop });
  }

  changeCard(i: number, card: CardAssets) {
    this.cards[i] = { face: i === this.cards.length - 1 ? withFoil(card) : card.front, backdrop: card.backdrop };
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
    const image = sealed ? this.wrapper.front : stage === "last" ? this.wrapper.back().front : card.face;
    const backdrop = sealed ? this.wrapper.backdrop : card.backdrop;

    // The painting out of focus, with a pool of light behind the card
    const cover = Math.max(w, h) * 1.1;
    ctx.fillStyle = "#080604";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop, (w - cover) / 2, (h - cover) / 2, cover, cover);
    const dark = ctx.createRadialGradient(w / 2, h * 0.47, 0, w / 2, h * 0.47, Math.hypot(w, h) * 0.56);
    dark.addColorStop(0, "rgba(8,6,4,0.35)");
    dark.addColorStop(1, "rgba(8,6,4,0.93)");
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
