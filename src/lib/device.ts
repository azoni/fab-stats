/**
 * What somebody has in front of them, as far as their browser tells. The way from GEM to here
 * depends on it: only computers have our extension, and on a phone every browser keeps its
 * bookmarks in another place.
 */
export interface Device {
  type: "computer" | "phone" | "tablet";
  /** An iPhone or iPad */
  apple: boolean;
  /**
   * On computers, "chrome" stands for all browsers that take Chrome's extensions, except Edge.
   * On phones it's Chrome itself (Brave says it is, too). "other" can also be an app that shows
   * the page in a window of its own, as Instagram does. Those have no bookmarks.
   */
  browser: "chrome" | "edge" | "firefox" | "safari" | "other";
}

type Browser = Pick<Navigator, "userAgent" | "maxTouchPoints">;

/** An iPad says it's a Mac, but no Mac has a touch screen. */
export const isAppleTouch = ({ userAgent, maxTouchPoints }: Browser = navigator): boolean =>
  /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/** The store that has our extension for this browser. Null on phones and for the browsers without one. */
export function storeFor({ type, browser }: Device): "chrome" | "firefox" | null {
  if (type !== "computer" || browser === "safari" || browser === "other") return null;
  return browser === "firefox" ? "firefox" : "chrome";
}

export function readDevice(browser: Browser): Device {
  const { userAgent } = browser;
  const apple = isAppleTouch(browser);
  const android = /Android/i.test(userAgent);
  if (!apple && !android) return { type: "computer", apple, browser: onComputer(userAgent) };
  const isPhone = apple ? /iPhone|iPod/i.test(userAgent) : /Mobile/.test(userAgent);
  return { type: isPhone ? "phone" : "tablet", apple, browser: onPhone(userAgent) };
}

function onComputer(userAgent: string): Device["browser"] {
  if (/ Firefox\//.test(userAgent)) return "firefox";
  if (/ Edg\//.test(userAgent)) return "edge";
  if (/ Chrome\//.test(userAgent)) return "chrome";
  return / Safari\//.test(userAgent) ? "safari" : "other";
}

/** The others add their own name to what Chrome or Safari say. */
function onPhone(userAgent: string): Device["browser"] {
  if (/ Firefox\//.test(userAgent)) return "firefox";
  if (/ CriOS\/|like Gecko\) Chrome\/[\d.]+( Mobile)? Safari\/[\d.]+$/.test(userAgent)) return "chrome";
  if (/ Version\/[\d.]+( Mobile\/\w+)? Safari\/[\d.]+$/.test(userAgent)) return "safari";
  return "other";
}
