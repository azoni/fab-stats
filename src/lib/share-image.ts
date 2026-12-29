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
  /** Safari draws a card before the images on it are ready, and the picture comes out without
   *  them. This draws until they are in. It takes about a second longer, so it's for pictures
   *  that are made ahead of the tap. */
  waitForImages?: boolean;
}

/** Safari, and every browser on an iPhone. */
const isWebKit = () => /AppleWebKit\//.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);

/** The images show up from the second or third try on. While one is missing the file is
 *  smaller, so the biggest file is the complete picture. */
async function drawUntilComplete(svg: string, el: HTMLElement, ratio: number, backgroundColor: string): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = el.offsetWidth * ratio;
  canvas.height = el.offsetHeight * ratio;
  const context = canvas.getContext("2d")!;
  let best: Blob | null = null;
  for (let tries = 1; tries <= 8; tries++) {
    const card = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => setTimeout(resolve, 100, img);
      img.onerror = reject;
      img.src = svg;
    });
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(card, 0, 0, canvas.width, canvas.height);
    const next = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (next && next.size > (best?.size ?? 0)) best = next;
    else if (tries > 3) break;
  }
  return best;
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

/** Convert a card DOM node to a PNG blob via html-to-image. */
export async function captureCardBlob(
  el: HTMLElement,
  opts: CaptureOptions,
): Promise<Blob | null> {
  const { toBlob, toSvg } = await import("html-to-image");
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
    if (opts.waitForImages && isWebKit()) {
      return await drawUntilComplete(await toSvg(el, base), el, base.pixelRatio, base.backgroundColor);
    }
    return await toBlob(el, base);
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
  return handOverImage(await captureCardBlob(el, opts), opts);
}

type HandOverOptions = Pick<CopyOptions, "fileName" | "shareTitle" | "shareText" | "fallbackText">;

/** Phones and tablets have a share sheet that takes a picture to a chat or a post. */
export function canShareImages(): boolean {
  if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return false;
  return !!navigator.canShare?.({ files: [new File([""], "picture.png", { type: "image/png" })] });
}

/** Opens the share sheet with a finished picture. Browsers only allow that right after
 *  a tap, so there is no time to draw the picture first. False: it didn't open. */
export async function shareImage(blob: Blob, opts: HandOverOptions): Promise<boolean> {
  try {
    const file = new File([blob], opts.fileName, { type: "image/png" });
    await navigator.share({ title: opts.shareTitle, text: opts.shareText, files: [file] });
    return true;
  } catch (err) {
    // Closed by the player: that's an answer, too
    return err instanceof DOMException && err.name === "AbortError";
  }
}

/** Clipboard, then share sheet (mobile), then text. */
export async function handOverImage(blob: Blob | null, opts: HandOverOptions): Promise<ShareResult> {
  // 1. Try copying image to clipboard (works on desktop and modern mobile browsers)
  if (blob && navigator.clipboard?.write) {
    try {
      // Safari requires ClipboardItem values to be Promises for async clipboard
      const item = new ClipboardItem({
        "image/png": Promise.resolve(blob),
      });
      await navigator.clipboard.write([item]);
      return "image";
    } catch {
      // ClipboardItem with image/png not supported — fall through
    }
  }

  // 2. Mobile fallback: use native share sheet
  const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobileDevice && blob && navigator.share) {
    try {
      const file = new File([blob], opts.fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: opts.shareTitle, text: opts.shareText, files: [file] });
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
