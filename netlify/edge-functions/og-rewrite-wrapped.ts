/**
 * A link to a player's Wrapped foil, /wrapped/<name>-<code>. Its name, its numbers and its picture
 * go into the head, for the preview in chats and posts, and the card itself goes into the page, so
 * it's there at once. An address nobody made shows the page as it is.
 */
interface SharedLink {
  foil: { name: string };
  title: string;
  description: string;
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

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** With functions as replacements, so a "$" in a name stays one */
function setMeta(html: string, attribute: "property" | "name", key: string, value: string): string {
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}"/>`;
  const old = new RegExp(`<meta\\s+${attribute}="${key}"\\s+content="[^"]*"\\s*/?>`);
  return old.test(html) ? html.replace(old, () => tag) : html.replace("</head>", () => `${tag}</head>`);
}

export default async function handler(request: Request, context: { next: () => Promise<Response> }) {
  const url = new URL(request.url);
  const id = url.pathname.split("/")[2] ?? "";
  if (!isLinkId(id)) return context.next();

  const [response, link] = await Promise.all([context.next(), findLink(id, url)]);
  if (!link || !(response.headers.get("content-type") || "").includes("text/html")) return response;

  const address = `${url.origin}/wrapped/${id}`;
  const picture = `${url.origin}/og/wrapped/${id}.jpg`;
  let html = await response.text();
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
  // For the page (`SharedFoilPage.tsx`): the picture, which shows before any code is there, and the
  // card. It's data, not code, and a "<" could end the tag early.
  const data = JSON.stringify(link).replace(/</g, "\\u003c");
  const forPage = [
    `<link rel="preload" as="image" href="/og/wrapped/${id}.jpg"/>`,
    `<style>:root{--shared-foil:url("/og/wrapped/${id}.jpg")}</style>`,
    `<script type="application/json" id="shared-foil" data-link="${id}">${data}</script>`,
  ].join("");
  html = html.replace("</head>", () => `${forPage}</head>`);

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("etag");
  return new Response(html, { status: response.status, headers });
}
