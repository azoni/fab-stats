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

  const blob = await captureCardBlob(el, opts);

  // 1. Try copying image to clipboard (works on desktop and modern mobile browsers)
  if (blob && (await copyImage(blob))) return "image";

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

/** Puts a picture on the clipboard. False: this browser can't. */
export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    // Safari requires ClipboardItem values to be Promises for async clipboard
    await navigator.clipboard.write([new ClipboardItem({ "image/png": Promise.resolve(blob) })]);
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

/** Phones and tablets have a share sheet that takes a picture to a chat or a post. */
export function canShareImages(): boolean {
  if (!/Android/i.test(navigator.userAgent) && !isAppleTouch()) return false;
  return !!navigator.canShare?.({ files: [new File([""], "picture.png", { type: "image/png" })] });
}

/** What goes to the share sheet. On an iPhone, title and text become things of their own beside the
 *  picture: some apps then take only the text, others aren't offered at all. There it goes alone. */
function forShareSheet(blob: Blob, { fileName, shareTitle, shareText }: SheetOptions): ShareData {
  const files = [new File([blob], fileName, { type: blob.type || "image/png" })];
  return isAppleTouch() ? { files } : { title: shareTitle, text: shareText, files };
}

/** Opens the share sheet with a finished picture or video. Browsers only allow that right after
 *  a tap, so there is no time to make it first. False: it didn't open. */
export async function shareImage(blob: Blob, opts: SheetOptions): Promise<boolean> {
  try {
    await navigator.share(forShareSheet(blob, opts));
    return true;
  } catch (err) {
    // Closed by the player: that's an answer, too
    return err instanceof DOMException && err.name === "AbortError";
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
