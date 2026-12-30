/**
 * Shared image capture + copy/download/share logic for share card modals.
 *
 * Returns what actually happened so the caller can show accurate feedback:
 *  "image"  – image blob copied to clipboard
 *  "shared" – handed off to native share sheet (mobile)
 *  "text"   – fell back to copying text (URL / description)
 *  "failed" – nothing worked
 */

export type ShareResult = "image" | "shared" | "text" | "failed";

interface CaptureOptions {
  backgroundColor: string;
  pixelRatio?: number;
  /** Retry without <img> elements on CORS failure. Defaults to true. */
  retryWithoutImages?: boolean;
}

/**
 * Convert an <img> element's src to an inline data URL via canvas.
 * This avoids CORS/tainted-canvas issues with html-to-image.
 */
async function inlineImageSrc(img: HTMLImageElement): Promise<string | null> {
  try {
    // If already a data URL, nothing to do
    if (img.src.startsWith("data:")) return null;

    const res = await fetch(img.src);
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Every browser on an iPhone is Safari inside. */
const isSafari = () =>
  /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Safari says that a drawing is loaded before the pictures in it are, and leaves them out. So it's
 *  drawn again until they have come and nothing changes anymore. */
async function toBlobInSafari(
  el: HTMLElement,
  options: { pixelRatio: number; backgroundColor: string; cacheBust: boolean },
): Promise<Blob | null> {
  const { toSvg } = await import("html-to-image");
  const drawing = new Image();
  drawing.src = await toSvg(el, options);
  await drawing.decode();

  const canvas = document.createElement("canvas");
  canvas.width = el.offsetWidth * options.pixelRatio;
  canvas.height = el.offsetHeight * options.pixelRatio;
  const small = document.createElement("canvas");
  small.width = small.height = 48;
  const [context, thumbnail] = [canvas.getContext("2d"), small.getContext("2d")];
  if (!context || !thumbnail) return null;
  const draw = () => {
    context.fillStyle = options.backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(drawing, 0, 0, canvas.width, canvas.height);
    thumbnail.drawImage(canvas, 0, 0, small.width, small.height);
    return small.toDataURL();
  };

  const first = draw();
  let last = first;
  for (let tries = 0, same = 0; tries < 12 && same < 2; tries++) {
    await pause(80);
    const now = draw();
    same = now === last && now !== first ? same + 1 : 0;
    last = now;
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Convert a card DOM node to a PNG blob via html-to-image. */
export async function captureCardBlob(
  el: HTMLElement,
  opts: CaptureOptions,
): Promise<Blob | null> {
  const { toBlob } = await import("html-to-image");
  // Use lower pixel ratio on mobile to keep image size manageable for share sheets
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const defaultRatio = isMobile ? 1.5 : 2;
  const base = { pixelRatio: opts.pixelRatio ?? defaultRatio, backgroundColor: opts.backgroundColor, cacheBust: true };

  // A 1x1 transparent GIF — used to blank an image that can't be inlined so it
  // can't taint the canvas (which would otherwise force ALL images to be dropped).
  const TRANSPARENT_PX =
    "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

  // Inline all <img> src attributes as data URLs to avoid CORS issues
  const images = Array.from(el.querySelectorAll("img"));
  const originalSrcs: string[] = images.map((img) => img.src);
  try {
    await Promise.all(
      images.map(async (img) => {
        if (img.src.startsWith("data:")) return; // already inline — leave it
        const dataUrl = await inlineImageSrc(img);
        // Inline what we can; blank anything that fails (e.g. a non-CORS custom
        // image) so a single bad image doesn't wipe every image from the export.
        img.src = dataUrl || TRANSPARENT_PX;
      }),
    );
    return await (isSafari() && images.length > 0 ? toBlobInSafari : toBlob)(el, base);
  } catch {
    if (opts.retryWithoutImages !== false) {
      try {
        return await toBlob(el, { ...base, filter: (node: HTMLElement) => node.tagName !== "IMG" });
      } catch {
        return null;
      }
    }
    return null;
  } finally {
    // Restore original src attributes so the preview isn't broken
    images.forEach((img, i) => { img.src = originalSrcs[i]; });
  }
}

interface CopyOptions extends CaptureOptions {
  /** Filename used for mobile share sheet. */
  fileName: string;
  /** Title for mobile share sheet. */
  shareTitle: string;
  /** Text body for mobile share or clipboard text fallback. */
  shareText: string;
  /** Shorter text used as the final clipboard fallback (usually just a URL). */
  fallbackText: string;
}

/** Capture card → try clipboard image → try native share (mobile) → fall back to text. */
export async function copyCardImage(
  el: HTMLElement | null,
  opts: CopyOptions,
): Promise<ShareResult> {
  if (!el) return "failed";

  // 1. Try copying image to clipboard (works on desktop and modern mobile browsers). Safari only
  //    allows it right with the tap, so it gets the picture while that is still in the making.
  const making = captureCardBlob(el, opts);
  if (await copyImage(making)) return "image";
  const blob = await making;

  // 2. Mobile fallback: use native share sheet
  const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobileDevice && blob && navigator.share) {
    try {
      const data = forShareSheet(blob, opts);
      if (navigator.canShare?.(data)) {
        await navigator.share(data);
        return "shared";
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "failed";
    }
  }

  // 3. Fallback: copy text
  try {
    await navigator.clipboard.writeText(opts.fallbackText);
    return "text";
  } catch {
    return "failed";
  }
}

/** Puts a picture on the clipboard, finished or still in the making. False: this browser can't. */
export async function copyImage(picture: Blob | Promise<Blob | null>): Promise<boolean> {
  const png = Promise.resolve(picture).then((blob) => blob ?? Promise.reject(new Error("There is no picture")));
  // Not every browser looks at it before it says no
  png.catch(() => {});
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

/** Puts a text on the clipboard. It may still be on its way, null if it never comes: Safari only
 *  allows this right with the tap. */
export async function copyText(text: string | Promise<string | null>): Promise<boolean> {
  try {
    if (typeof text === "string") await navigator.clipboard.writeText(text);
    else {
      const plain = text.then((words) =>
        words === null ? Promise.reject(new Error("There is no text")) : new Blob([words], { type: "text/plain" }),
      );
      plain.catch(() => {});
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": plain })]);
    }
    return true;
  } catch {
    return false;
  }
}

type SheetOptions = Pick<CopyOptions, "fileName" | "shareTitle" | "shareText">;

/** An iPad says it's a Mac, but no Mac has a touch screen. */
const isAppleTouch = () =>
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Phones and tablets have a share sheet that takes things to a chat or a post. */
export const hasShareSheet = (): boolean =>
  (/Android/i.test(navigator.userAgent) || isAppleTouch()) && !!navigator.share;

/** Opens the share sheet. Browsers only allow that right after a tap, so everything has to be
 *  ready before it. False: it didn't open. */
async function openShareSheet(data: ShareData): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch (err) {
    // Closed by the player: that's an answer, too
    return err instanceof DOMException && err.name === "AbortError";
  }
}

/** With a link. The app it goes to shows its picture by itself. */
export const shareLink = ({ title, text, url }: { title: string; text: string; url: string }): Promise<boolean> =>
  openShareSheet(isAppleTouch() ? { title, url } : { title, text, url });

/** What goes to the share sheet. On an iPhone, a text becomes a thing of its own beside the picture:
 *  some apps then take only the text, others aren't offered at all. There it goes alone. */
function forShareSheet(blob: Blob, { fileName, shareTitle, shareText }: SheetOptions): ShareData {
  const files = [new File([blob], fileName, { type: blob.type || "image/png" })];
  return isAppleTouch() ? { files } : { title: shareTitle, text: shareText, files };
}

/** With a finished picture or video */
export const shareImage = (blob: Blob, opts: SheetOptions): Promise<boolean> =>
  openShareSheet(forShareSheet(blob, opts));

/** Download the card as a PNG file. Always works if toBlob succeeds. */
export async function downloadCardImage(
  el: HTMLElement | null,
  opts: CaptureOptions & { fileName: string },
): Promise<boolean> {
  if (!el) return false;
  return saveImage(await captureCardBlob(el, opts), opts.fileName);
}

export function saveImage(blob: Blob | null, fileName: string): boolean {
  if (!blob) return false;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // An iPhone asks first and only then reads the file
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
