/** Only for the preview of this change: does a function get the key for Netlify's cache? It takes no
 *  input, forgets a name that nothing is kept under, and goes before this is live. */
import { forgetAnswers } from "./lib/wrapped-links.ts";

export default async function handler(): Promise<Response> {
  const result = await forgetAnswers(["wrapped-nobody"]).then(
    () => "works",
    (error) => String(error),
  );
  return Response.json(
    { key: !!process.env.NETLIFY_PURGE_API_TOKEN, site: !!process.env.SITE_ID, result },
    { headers: { "cache-control": "no-store" } },
  );
}
