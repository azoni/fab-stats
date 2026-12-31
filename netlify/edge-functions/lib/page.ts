/** For the functions that write something into a finished page before it goes out. */
export interface Page {
  html: string;
  status: number;
  headers: Headers;
}

/** The page is a file and comes in no time. But once this step hung until Netlify gave up, after 40
 *  seconds, and the visitor got nothing. So after this long the page is asked for a second time. */
const PATIENCE_MS = 3000;

async function read(answer: Promise<Response>): Promise<Page> {
  const response = await answer;
  const headers = new Headers(response.headers);
  // They belong to the page as it was
  for (const name of ["content-length", "content-encoding", "etag"]) headers.delete(name);
  return { html: await response.text(), status: response.status, headers };
}

/** The page behind the address. `file` is an address that brings the same one without these functions. */
export async function findPage(next: () => Promise<Response>, file: URL): Promise<Page> {
  let clock: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    clock = setTimeout(resolve, PATIENCE_MS, null);
  });
  const page = await Promise.race([read(next()).catch(() => null), late]);
  clearTimeout(clock);
  return page ?? read(fetch(file));
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Something for a script. A "<" in there could end its tag early. */
export const forScript = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

// All of these replace with functions, so a "$" in a name stays one

export const setTitle = (html: string, title: string) =>
  html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);

export function setMeta(html: string, attribute: "property" | "name", key: string, value: string): string {
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}"/>`;
  const old = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`);
  return old.test(html) ? html.replace(old, () => tag) : html.replace("</head>", () => `${tag}</head>`);
}

/** The words for an element with `data-awaits`. It waits for them unseen, or as a grey bar. */
export function setWords(html: string, awaits: string, words: string): string {
  const element = new RegExp(`(<(\\w+)\\b[^>]* data-awaits="${awaits}"[^>]*>)[^<]*(?=</\\2>)`);
  return html.replace(
    element,
    (_, tag: string) => tag.replace(/\s*\b(invisible|awaits-words)\b/, "") + escapeHtml(words),
  );
}
