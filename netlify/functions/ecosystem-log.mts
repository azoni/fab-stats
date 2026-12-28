/**
 * Reports what happens on the site to the activity feed on azoni.ai and to the
 * tool server.
 *
 *   POST { type, count? }
 *
 * Anyone can call this address, so it takes the kind of event and a number and
 * nothing else. The words come from here: no names, no text from outside.
 */
const MCP_URL = process.env.MCP_URL || "https://azoni-mcp.onrender.com";
const MCP_ADMIN_KEY = process.env.MCP_ADMIN_KEY;
const PORTFOLIO_URL = "https://azoni.netlify.app/.netlify/functions/log-agent-activity";
const PORTFOLIO_SECRET = process.env.AGENT_WEBHOOK_SECRET;

/** "#" stands for the count. */
const EVENTS: Record<string, string> = {
  page_view_summary: "# page views today",
  match_logged: "Match logged",
  matches_imported: "# matches imported",
  minigame_completed: "Minigame completed",
  fabstats_activity: "FaB Stats activity",
};

function titleOf(type: unknown, count: unknown): string | null {
  if (typeof type !== "string" || !Object.hasOwn(EVENTS, type)) return null;
  const words = EVENTS[type];
  if (!words.includes("#")) return words;
  const known = typeof count === "number" && Number.isInteger(count) && count > 0 && count < 1_000_000;
  return known ? words.replace("#", String(count)) : null;
}

async function send(url: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  }).catch(() => {});
}

export default async function handler(req: Request) {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const body = (await req.json().catch(() => null)) as { type?: unknown; count?: unknown } | null;
  const title = titleOf(body?.type, body?.count);
  if (!title) return Response.json({ ok: false }, { status: 400 });

  const event = { type: body?.type, title, source: "fabstats", description: "" };
  await Promise.all([
    PORTFOLIO_SECRET && send(PORTFOLIO_URL, { ...event, secret: PORTFOLIO_SECRET }),
    MCP_ADMIN_KEY && send(`${MCP_URL}/activity/log`, event, { Authorization: `Bearer ${MCP_ADMIN_KEY}` }),
  ]);
  return Response.json({ ok: true });
}
