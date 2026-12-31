/**
 * Reads a player's history out of GEM's pages. It is the same file that the browser extension
 * uses on GEM itself, so a page that changed there is mended once for both. The site has the
 * new version right away, the extension after its next release.
 */
import "../../extension/gem-reader.js";

export interface GemEvent {
  /** GEM's number of the event */
  gemEventId: string;
  name: string;
  /** "" while the event is running, or if it couldn't be read */
  date: string;
  running?: boolean;
  /** "Unknown" if GEM doesn't say */
  hero: string;
  matches: { round: number; roundLabel: string; opponent: string; opponentGemId: string; result: string }[];
}

export interface GemHistory {
  /** The newest first, after them the ones that are still running */
  events: GemEvent[];
  /** The player's own GEM number, "" if GEM didn't say */
  gemId: string;
  /** Pages that couldn't be read */
  missedPages: number;
}

interface ReadOptions {
  /** Stops at a page with nothing but known events, as the rest is older. `all`: every event so
   *  far, with the ones on the player page, where those are that are still running */
  isKnown?: (event: GemEvent, all: GemEvent[]) => boolean | Promise<boolean>;
  /** False stops right away, without events: it's somebody else's history */
  isPlayer?: (gemId: string) => boolean;
  onProgress?: (page: number, pages: number, events: number) => void;
}

interface Reader {
  readHistory: (getPage: (address: string) => Promise<Document>, options?: ReadOptions) => Promise<GemHistory>;
  /** What parseExtensionJson() reads, as an object */
  toPayload: (events: GemEvent[], gemId: string, extensionVersion: string) => { userGemId: string; matches: object[] };
  /** "YYYY-MM-DD", or "" if GEM wrote the day in a way we don't know */
  parseDate: (text: string) => string;
}

export const { readHistory, toPayload, parseDate } = (globalThis as unknown as { FabStatsGem: Reader }).FabStatsGem;
