/**
 * Tells Bing and the other search engines behind IndexNow (https://www.indexnow.org) which
 * pages the site has. For a release with new pages; what changes on them, they find
 * through the sitemap. Google doesn't take part, it reads the sitemap.
 *
 *   npx tsx scripts/submit-indexnow.ts
 *
 * The key isn't a secret: public/<key>.txt proves that the sender belongs to the site.
 */
const HOST = "www.fabstats.net";
const KEY = "c75fa619f8745c96c25f868fb4f0a16c";

async function main() {
  const sitemap = await fetch(`https://${HOST}/sitemap.xml`);
  const urlList = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!sitemap.ok || !urlList.length) throw new Error(`No addresses in the sitemap (${sitemap.status})`);

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, urlList }),
  });
  console.log(`${urlList.length} addresses sent, answer ${res.status}`);
  if (!res.ok) process.exitCode = 1;
}

void main();
