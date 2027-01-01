/**
 * The browser extension, asked from the site: it fetches the player's own pages from GEM with
 * the sign-in their browser has there (extension/background.js). Before version 2.6.0 it
 * doesn't answer, so here it counts as missing.
 */

/** Its address in Chrome. Edge, Brave and Opera take it from the same store. */
const IN_STORE = "kcaaaibikofempdbphoeeljdbjakhmjh";

/** Where to get it */
export const STORE_PAGES = {
  chrome: `https://chromewebstore.google.com/detail/fab-stats-gem-exporter/${IN_STORE}`,
  firefox: "https://addons.mozilla.org/firefox/addon/fab-stats-gem-exporter/",
};

/** A build for trying out changes before the store has them. It only talks to previews. */
const TRIAL = "eomdinofnnmoahlafppngbpbhblonnde";

type Question = { ask: "hello" } | { ask: "page"; path: string };
interface Answer {
  version?: string;
  html?: string;
  error?: string;
}
type Ask = (question: Question) => Promise<Answer | undefined>;

/** How long a question may take. A page of GEM can be slow. */
const PATIENCE = { hello: 8000, page: 30_000 };

/** Why nothing came from GEM. "other-player": somebody else is signed in there. "other-account":
 *  somebody with an account of their own here, or the same player under another one.
 *  "unreadable": its pages aren't what we know. "failed": it didn't get as far as GEM, or not back. */
export type Trouble = "signed-out" | "no-answer" | "other-player" | "other-account" | "unreadable" | "failed";

export class GemError extends Error {
  constructor(
    readonly trouble: Trouble,
    /** The number of whoever is signed in, if that's the trouble */
    readonly otherGemId?: string,
  ) {
    super(`GEM: ${trouble}`);
  }
}

/** What the pages say about it */
export function troubleIn(e: unknown): { trouble: Trouble; otherGemId?: string } {
  if (e instanceof GemError) return { trouble: e.trouble, otherGemId: e.otherGemId };
  console.error("Getting matches from GEM failed:", e);
  return { trouble: "failed", otherGemId: undefined };
}

interface ChromeOnPages {
  runtime?: {
    sendMessage?: (id: string, question: Question, reply: (answer?: Answer) => void) => void;
    lastError?: unknown;
  };
}

/** Chrome only gives pages these functions if an extension wants to hear from them. */
function chromeAsk(id: string): Ask | null {
  const { runtime } = (window as { chrome?: ChromeOnPages }).chrome ?? {};
  if (!runtime?.sendMessage) return null;
  return (question) =>
    new Promise((resolve) => {
      runtime.sendMessage?.(id, question, (answer) => {
        // Looking at it keeps Chrome from reporting "no such extension" as an error of the page
        void runtime.lastError;
        resolve(answer);
      });
    });
}

/** In Firefox pages can't ask an extension. There a script of its own on this page passes it on. */
const firefoxAsk: Ask = (question) =>
  new Promise((resolve) => {
    const id = crypto.randomUUID();
    const hear = (event: MessageEvent) => {
      if (event.source !== window || event.data?.fromFabStatsExtension !== id) return;
      window.removeEventListener("message", hear);
      resolve(event.data.answer);
    };
    window.addEventListener("message", hear);
    // Without the extension nobody answers
    setTimeout(() => window.removeEventListener("message", hear), PATIENCE.page);
    window.postMessage({ toFabStatsExtension: id, message: question }, window.location.origin);
  });

const within = <T>(ms: number, answer: Promise<T>): Promise<T | undefined> =>
  Promise.race([answer, new Promise<undefined>((resolve) => setTimeout(resolve, ms))]);

interface Extension {
  version: string;
  ask: Ask;
}

async function search(): Promise<Extension | null> {
  const ways = navigator.userAgent.includes("Firefox/")
    ? [firefoxAsk]
    : [chromeAsk(IN_STORE), window.location.hostname === "www.fabstats.net" ? null : chromeAsk(TRIAL)];
  const found = await Promise.all(
    ways.map(async (ask) => {
      // Chrome says right away if there is no such extension, and ours may have to wake up first
      const answer = ask && (await within(PATIENCE.hello, ask({ ask: "hello" })));
      return ask && answer?.version ? { version: answer.version, ask } : null;
    }),
  );
  return found.find(Boolean) ?? null;
}

/** The one that answered, until the page is closed */
let extension: Extension | null = null;
let searching: Promise<void> | undefined;

function lookForIt(): Promise<void> {
  searching = search().then((found) => {
    extension ??= found;
  });
  return searching;
}

/** The version of the extension in this browser, null without one that answers. */
export async function findExtension(): Promise<string | null> {
  if (!extension) await (searching ?? lookForIt());
  return extension?.version ?? null;
}

/**
 * Says the version once there is an extension that answers. That can be now, or when the player
 * comes back from adding it: it answers on pages that were open before, too. Returns the way out.
 */
export function onceThere(tell: (version: string) => void): () => void {
  const look = async () => {
    if (document.visibilityState !== "visible") return;
    if (!extension) await lookForIt();
    if (!extension || stopped) return;
    stop();
    tell(extension.version);
  };
  let stopped = false;
  const stop = () => {
    stopped = true;
    document.removeEventListener("visibilitychange", look);
    window.removeEventListener("focus", look);
  };
  document.addEventListener("visibilitychange", look);
  window.addEventListener("focus", look);
  void look();
  return stop;
}

/** A page of the player's own profile on GEM, for example "/profile/history/?page=1". */
export async function getGemPage(address: string): Promise<Document> {
  const asked = extension?.ask({ ask: "page", path: address }) ?? Promise.resolve(undefined);
  const answer = await within(PATIENCE.page, asked);
  if (answer?.html === undefined) throw new GemError(answer?.error === "signed-out" ? "signed-out" : "no-answer");
  return new DOMParser().parseFromString(answer.html, "text/html");
}
