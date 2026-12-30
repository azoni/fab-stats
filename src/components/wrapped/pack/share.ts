/** The year card as a picture or a short film, to post. */
import { LINK_PICTURE_SIZE, type SharedFoil } from "@/lib/wrapped-link";
import { C, canvas, fit, gold, type Ctx, type Fonts } from "./canvas";
import type { Insets, PackView } from "./view";

export type Shape = "post" | "story";

/** In pixels. The line says where to get a pack. */
export const SHAPES: Record<Shape, { w: number; h: number; insets: Insets; line: number }> = {
  /** The tallest that feeds show in full */
  post: { w: 1080, h: 1350, insets: { top: 22, bottom: 118, left: 40, right: 40 }, line: 1284 },
  /** The apps put their own things over the top and the bottom of a story. */
  story: { w: 1080, h: 1920, insets: { top: 250, bottom: 410, left: 60, right: 60 }, line: 1578 },
};

const FPS = 30;
const BITRATE = 7_000_000;

/** Where to get one, and whose paintings these are */
function sign(ctx: Ctx, w: number, y: number, fonts: Fonts, strength = 1) {
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 12;
  ctx.font = `700 42px ${fonts.title}`;
  ctx.fillStyle = gold(ctx, y - 30, y + 4);
  ctx.fillText("Open yours: fabstats.net/wrapped", w / 2, y);
  ctx.font = `500 26px ${fonts.text}`;
  ctx.fillStyle = C.bone;
  ctx.fillText("Fan made, not an official product. Art © Legend Story Studios", w / 2, y + 38);
  ctx.restore();
}

export async function makePicture(view: PackView, shape: Shape, fonts: Fonts): Promise<Blob | null> {
  const { w, h, insets, line } = SHAPES[shape];
  const picture = await view.picture(w, h, insets);
  sign(picture.getContext("2d")!, w, line, fonts);
  return new Promise((resolve) => picture.toBlob(resolve, "image/png"));
}

/** Above and below the card, in the picture of a link */
export const LINK_PICTURE_MARGIN = 24;

/** For the link to the foil: the card, and beside it what's too small to read on it in a chat */
export async function makeLinkPicture(view: PackView, foil: SharedFoil, fonts: Fonts): Promise<HTMLCanvasElement> {
  const { w, h } = LINK_PICTURE_SIZE;
  // The page behind the link counts on the middle of the card being at 22.5% (`friend-foil.module.css`)
  const margin = LINK_PICTURE_MARGIN;
  const picture = await view.picture(w, h, { top: margin, bottom: margin, left: 40, right: 700 });
  const ctx = picture.getContext("2d")!;
  const [left, width] = [548, 604];
  const write = (words: string, y: number, size: number, ink: "gold" | "ivory" | "bone", x = left, room = width) => {
    const s = fit(
      ctx,
      words,
      (px) => `${ink === "bone" ? 500 : 700} ${px}px ${ink === "bone" ? fonts.text : fonts.title}`,
      size,
      room,
    );
    ctx.fillStyle = ink === "gold" ? gold(ctx, y - s * 0.7, y + s * 0.06) : C[ink];
    ctx.fillText(words, x, y);
  };
  ctx.save();
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 14;
  write(foil.name, 142, 112, "gold");
  write(`${foil.year} in Flesh and Blood`, 204, 46, "ivory");
  if (foil.honor) write(foil.flavor, 304, 50, "gold");
  else write(foil.type, 304, 50, "ivory");
  foil.columns.forEach(({ value, label }, i) => {
    const x = left + i * 208;
    write(value, 424, 92, "ivory", x, 188);
    write(label, 466, 36, "bone", x, 188);
  });
  write("Open yours: fabstats.net/wrapped", 562, 40, "gold");
  write("Fan made, not an official product. Art © Legend Story Studios", 598, 22, "bone");
  ctx.restore();
  return picture;
}

let encodes: Promise<boolean> | undefined;

/** Whether this browser can write films. The first time the answer takes a tenth of a second in
 *  which nothing moves, so it's asked before the pack is on the screen. */
export function canEncode(): Promise<boolean> {
  const { w: width, h: height } = SHAPES.story;
  return (encodes ??=
    typeof VideoEncoder === "undefined"
      ? Promise.resolve(false)
      : VideoEncoder.isConfigSupported({ codec: "avc1.640028", width, height, framerate: FPS, bitrate: BITRATE }).then(
          (answer) => !!answer.supported,
          () => false,
        ));
}

/** Films need 3D, too. */
export const canMakeFilm = async (view: PackView) => !!view.film && canEncode();

/** Opens the pack once more, picture by picture. The screen shows it meanwhile. */
export async function makeFilm(
  view: PackView,
  shape: Shape,
  fonts: Fonts,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
  signal.throwIfAborted();
  const { w, h, insets, line } = SHAPES[shape];
  const [frame, ctx] = canvas(w, h);
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(frame, { codec: "avc", quality: new Quality({ bitrate: BITRATE }) });
  output.addVideoTrack(source, { frameRate: FPS });
  const film = view.film!(w, h, insets);
  try {
    await output.start();
    const frames = Math.round(film.duration * FPS);
    for (let i = 0; i < frames; i++) {
      ctx.drawImage(film.at(i / FPS), 0, 0);
      sign(ctx, w, line, fonts, film.line(i / FPS));
      await source.add(i / FPS, 1 / FPS);
      if (i % 3 === 0) {
        onProgress(Math.round((i / frames) * 100));
        // Lets the screen follow, and a tap on "Close" through
        await new Promise((resolve) => setTimeout(resolve));
      }
      signal.throwIfAborted();
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    film.end();
  }
  return new Blob([target.buffer!], { type: "video/mp4" });
}
