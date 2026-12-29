/**
 * Builds the site anew once a week. The hero and format pages, the sitemap and llms.txt
 * are finished files with the community's numbers of the day they were built
 * (scripts/gen-community-numbers.ts), so without this they stay at the last release.
 *
 * BUILD_HOOK_URL is a build hook of this site, made in Netlify under Build & deploy.
 */
import type { Config } from "@netlify/functions";

export default async function handler() {
  const hook = process.env.BUILD_HOOK_URL;
  if (!hook) {
    console.log("[weekly-rebuild] BUILD_HOOK_URL isn't set, nothing to do");
    return;
  }
  const res = await fetch(hook, { method: "POST", body: "{}" });
  if (!res.ok) throw new Error(`[weekly-rebuild] The build hook answered ${res.status}`);
  console.log("[weekly-rebuild] Build started");
}

// Tuesday morning UTC: by then most of the weekend's matches are in
export const config: Config = {
  schedule: "0 9 * * 2",
};
