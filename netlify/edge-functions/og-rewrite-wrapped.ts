/**
 * A link to a player's Wrapped foil, /wrapped/<name>-<code>. Its name, its numbers and its picture
 * go into the head, for the preview in chats and posts. The words and the card itself go into the
 * page, so they are there before its code. An address nobody made shows the page as it is.
 */
interface SharedLink {
  foil: { name: string };
  title: string;
  description: string;
  invitation: string;
  picture: string;
}

const isLinkId = (id: string) => /^[a-z0-9_-]{3,20}-[a-z0-9]{6}$/.test(id);

async function findLink(id: string, site: URL): Promise<SharedLink | null> {
  try {
    const answer = await fetch(new URL(`/.netlify/functions/wrapped-link?id=${id}`, site), {
      signal: AbortSignal.timeout(6000),
    });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null;
  }
}

/** The page is a file and comes in no time. But once this step hung until Netlify gave up, after 40
 *  seconds, and the visitor got nothing. So after this long the page is asked for a second time. */
const PATIENCE_MS = 3000;

interface Page {
  html: string;
  status: number;
  headers: Headers;
}

async function read(answer: Promise<Response>): Promise<Page> {
  const response = await answer;
  return { html: await response.text(), status: response.status, headers: new Headers(response.headers) };
}

async function findPage(next: () => Promise<Response>, site: URL): Promise<Page> {
  let clock: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    clock = setTimeout(resolve, PATIENCE_MS, null);
  });
  const page = await Promise.race([read(next()).catch(() => null), late]);
  clearTimeout(clock);
  return page ?? read(fetch(new URL("/wrapped/_", site)));
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** With functions as replacements, so a "$" in a name stays one */
function setMeta(html: string, attribute: "property" | "name", key: string, value: string): string {
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}"/>`;
  const old = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`);
  return old.test(html) ? html.replace(old, () => tag) : html.replace("</head>", () => `${tag}</head>`);
}

/** An element of `FriendFoil.tsx` that waits, unseen, for its words */
function setWords(html: string, awaits: "title" | "invitation", words: string): string {
  const element = new RegExp(`(<(h1|p)\\b[^>]* data-awaits="${awaits}"[^>]*>)[^<]*(?=</\\2>)`);
  return html.replace(element, (_, tag: string) => tag.replace(/\s*\binvisible\b/, "") + escapeHtml(words));
}

/** Which addresses are meant stands in netlify.toml. If something goes wrong here, the page comes as it is. */
export const config = { onError: "bypass" };

export default async function handler(request: Request, context: { next: () => Promise<Response> }) {
  const url = new URL(request.url);
  const id = url.pathname.split("/")[2] ?? "";
  if (!isLinkId(id)) return context.next();

  const [page, link] = await Promise.all([findPage(() => context.next(), url), findLink(id, url)]);
  page.headers.delete("content-length");
  page.headers.delete("content-encoding");
  page.headers.delete("etag");
  return new Response(link ? withLink(page.html, id, link, url) : page.html, page);
}

function withLink(html: string, id: string, link: SharedLink, { origin }: URL): string {
  const address = `${origin}/wrapped/${id}`;
  const picture = `${origin}/og/wrapped/${id}.jpg`;
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(link.title)}</title>`);
  html = html.replace(/<link rel="canonical"[^>]*>/, () => `<link rel="canonical" href="${address}"/>`);
  for (const [attribute, key, value] of [
    ["name", "description", link.description],
    ["property", "og:title", link.title],
    ["property", "og:description", link.description],
    ["property", "og:url", address],
    ["property", "og:image", picture],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", `The foil card from ${link.foil.name}'s pack`],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", link.title],
    ["name", "twitter:description", link.description],
    ["name", "twitter:image", picture],
  ] as const)
    html = setMeta(html, attribute, key, value);
  html = setWords(html, "title", link.title);
  html = setWords(html, "invitation", link.invitation);
  // For the page (`SharedFoilPage.tsx`): the picture, which shows before any code is there and so
  // comes before it, and the card. It's data, not code, and a "<" could end the tag early.
  const data = JSON.stringify(link).replace(/</g, "\\u003c");
  const forPage = [
    `<link rel="preload" as="image" fetchpriority="high" href="${escapeHtml(link.picture)}"/>`,
    `<style>:root{--shared-foil:url("${link.picture}")}</style>`,
    `<script type="application/json" id="shared-foil" data-link="${id}">${data}</script>`,
  ].join("");
  return html.replace("</head>", () => `${forPage}</head>`);
}
