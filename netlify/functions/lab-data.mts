/**
 * Server-side data for the admins' /lab console.
 *
 *   GET /api/lab-data?view=content   → { articles, bios }
 *   GET /api/lab-data?view=seo       → SeoHealthData shape
 *
 * Uses firebase-admin, which bypasses the rules, to read internal collections
 * with drafts in them. So it answers admins only, and nothing is cached.
 */
import type { Context } from "@netlify/functions";
import { getAdminDb } from "./firebase-admin.ts";
import { isAdminRequest } from "./lib/admin-check.ts";

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "private, no-store",
};

async function contentView() {
  const db = getAdminDb();
  const [aSnap, bSnap] = await Promise.all([
    db.collection("articles").get(),
    db.collection("playerBios").get(),
  ]);
  const articles = aSnap.docs
    .map((d) => d.data())
    .filter((a) => Array.isArray(a.tags) && a.tags.includes("auto-generated"))
    .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
  const bios = bSnap.docs
    .map((d) => d.data())
    .sort((a, b) =>
      String(b.generatedAt ?? "").localeCompare(String(a.generatedAt ?? "")),
    );
  return { articles, bios };
}

async function latestDateDoc(col: string) {
  const db = getAdminDb();
  const snap = await db.collection(col).get();
  if (snap.empty) return null;
  const ids = snap.docs.map((d) => d.id).sort();
  const newest = snap.docs.find((d) => d.id === ids[ids.length - 1]);
  return newest ? newest.data() : null;
}

async function recentRuns(col: string, n: number) {
  const db = getAdminDb();
  try {
    const snap = await db
      .collection(col)
      .orderBy("ranAt", "desc")
      .limit(n)
      .get();
    return snap.docs.map((d) => d.data());
  } catch {
    return [];
  }
}

async function seoView() {
  const [linkAudit, webVitals, syncRuns, metaArticleRuns] = await Promise.all([
    latestDateDoc("seoAudits"),
    latestDateDoc("webVitals"),
    recentRuns("kg-sync-runs", 5),
    recentRuns("meta-article-runs", 5),
  ]);
  return { linkAudit, webVitals, syncRuns, metaArticleRuns };
}

const handler = async (req: Request, _ctx: Context): Promise<Response> => {
  void _ctx;
  if (!(await isAdminRequest(req))) return Response.json({ error: "Admins only." }, { status: 403 });
  const view = new URL(req.url).searchParams.get("view") ?? "content";
  try {
    const data = view === "seo" ? await seoView() : await contentView();
    return new Response(JSON.stringify(data), { status: 200, headers: HEADERS });
  } catch (err) {
    console.error("[lab-data] failed:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: HEADERS,
    });
  }
};

export default handler;
