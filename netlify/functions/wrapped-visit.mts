/**
 * Counts how often links to players' Wrapped foils are opened. It's one number per day for all of them,
 * for the admin's page. The page behind a link asks for it once, unless it's the player's own link.
 *
 *   POST  → { counted }
 */
import type { Config, Context } from "@netlify/functions";
import { getAdminDb } from "./firebase-admin.ts";
import { countVisit } from "./lib/wrapped-links.ts";

export default async function handler(req: Request, { deploy }: Context): Promise<Response> {
  try {
    // A preview of the site has the same database, and there we only try things out
    const counted = deploy.published && (await countVisit(getAdminDb(), req.headers.get("user-agent")));
    return Response.json({ counted });
  } catch (error) {
    console.error("[wrapped-visit]", error);
    return Response.json({ counted: false }, { status: 500 });
  }
}

export const config: Config = {
  path: "/api/wrapped-visit",
  method: "POST",
  // So nobody runs the number up with a script
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
