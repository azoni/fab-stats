/**
 * A link to a player's Wrapped foil, /wrapped/<name>-<code>. Its name, its numbers and its picture
 * go into the head, for the preview in chats and posts. The words and the card itself go into the
 * page, so they are there before its code. An address nobody made shows the page as it is.
 */
import { escapeHtml, findPage, forScript, setMeta, setTitle, setWords } from "./lib/page.ts";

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

/** Which addresses are meant stands in netlify.toml. If something goes wrong here, the page comes as it is. */
export const config = { onError: "bypass" };

export default async function handler(request: Request, context: { next: () => Promise<Response> }) {
  const url = new URL(request.url);
  const id = url.pathname.split("/")[2] ?? "";
  if (!isLinkId(id)) return context.next();

  const [page, link] = await Promise.all([
    findPage(() => context.next(), new URL("/wrapped/_", url)),
    findLink(id, url),
  ]);
  return new Response(link ? withLink(page.html, id, link, url) : page.html, page);
}

function withLink(html: string, id: string, link: SharedLink, { origin }: URL): string {
  const address = `${origin}/wrapped/${id}`;
  const picture = `${origin}/og/wrapped/${id}.jpg`;
  html = setTitle(html, link.title);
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
  // Elements of `FriendFoil.tsx`
  html = setWords(html, "title", link.title);
  html = setWords(html, "invitation", link.invitation);
  // For the page (`SharedFoilPage.tsx`): the picture, which shows before any code is there and so
  // comes before it, and the card.
  const forPage = [
    `<link rel="preload" as="image" fetchpriority="high" href="${escapeHtml(link.picture)}"/>`,
    `<style>:root{--shared-foil:url("${link.picture}")}</style>`,
    `<script type="application/json" id="shared-foil" data-link="${id}">${forScript(link)}</script>`,
  ].join("");
  return html.replace("</head>", () => `${forPage}</head>`);
}
