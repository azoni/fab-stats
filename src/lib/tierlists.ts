import {
  collection,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  getDocs,
  limit as fbLimit,
} from "firebase/firestore";
import { db } from "./firebase";
import { searchCards, getCardById } from "./cards";
import { isRetiredImageUrl } from "./card-images";
import { searchHeroes, getHeroPortraitUrl } from "./heroes";

export type TierItemKind = "card" | "hero" | "custom";

export interface TierItem {
  /** Unique instance id (an item can only live in one place at a time). */
  id: string;
  label: string;
  imageUrl: string;
  kind: TierItemKind;
  /** Source ref for dedup ("card:<id>" / "hero:<name>"); absent for custom. */
  refId?: string;
  /** Alternate art tried if `imageUrl` fails to load (newest sets not on the CDN). */
  imageUrlFallback?: string;
}

export interface Tier {
  id: string;
  label: string;
  color: string; // hex
}

export interface TierListDoc {
  id: string;
  title: string;
  /** Short blurb shown on the Discover card before opening the list. */
  description?: string;
  tiers: Tier[];
  /** container id (tier id or POOL_ID) → ordered item ids. */
  placement: Record<string, string[]>;
  items: Record<string, TierItem>;
  ownerUid: string;
  ownerName?: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

/** The unranked tray. NOTE: this is used as a Firestore map key in `placement`, so it
 *  must NOT match /__.*__/ (Firestore reserves double-underscore field names) — a
 *  reserved key makes every setDoc reject with a generic failure. */
export const POOL_ID = "unranked";

/** Classic S→F red-to-green ramp. */
export const DEFAULT_TIERS: Tier[] = [
  { id: "s", label: "S", color: "#f87171" },
  { id: "a", label: "A", color: "#fb923c" },
  { id: "b", label: "B", color: "#fbbf24" },
  { id: "c", label: "C", color: "#facc15" },
  { id: "d", label: "D", color: "#a3e635" },
  { id: "f", label: "F", color: "#4ade80" },
];

export const TIER_COLORS = [
  "#f87171", "#fb923c", "#fbbf24", "#facc15", "#a3e635",
  "#4ade80", "#34d399", "#22d3ee", "#60a5fa", "#a78bfa", "#f472b6", "#9ca3af",
];

let _seq = 0;
function uid(prefix = "i"): string {
  _seq += 1;
  const rnd =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.abs(((_seq * 2654435761) >>> 0)).toString(36);
  return `${prefix}_${rnd}${_seq.toString(36)}`;
}

export function newTierListId(): string {
  return uid("tl");
}

// ── Autocomplete over the card DB + heroes ───────────────────────────────────

export interface ItemSuggestion {
  label: string;
  imageUrl: string;
  kind: "card" | "hero";
  refId: string;
  sub: string; // class / "Hero" — shown dim in the dropdown
  imageUrlFallback?: string;
}

/** Combined, relevance-ranked suggestions across heroes + released cards. */
export function searchItems(q: string, max = 24): ItemSuggestion[] {
  const queryStr = q.trim();
  if (queryStr.length < 1) return [];
  const lower = queryStr.toLowerCase();

  const out: ItemSuggestion[] = [];
  for (const h of searchHeroes(queryStr)) {
    out.push({
      label: h.name,
      imageUrl: getHeroPortraitUrl(h.name) || h.imageUrl || "",
      kind: "hero",
      refId: `hero:${h.name}`,
      sub: "Hero",
      // The newest heroes have no portrait yet; their card scan stands in.
      imageUrlFallback: h.imageUrl || undefined,
    });
  }
  for (const c of searchCards(queryStr)) {
    out.push({
      label: c.name,
      imageUrl: c.imageUrl,
      kind: "card",
      refId: `card:${c.cardIdentifier}`,
      sub: c.classes[0] || c.types[0] || "Card",
      imageUrlFallback: c.imageUrlFallback,
    });
  }

  // Rank the FULL match set before trimming — prefix matches first, then shorter
  // names (closer matches), then alpha — so a prefix hit is never sliced away.
  out.sort((a, b) => {
    const ap = a.label.toLowerCase().startsWith(lower) ? 0 : 1;
    const bp = b.label.toLowerCase().startsWith(lower) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    if (a.label.length !== b.label.length) return a.label.length - b.label.length;
    return a.label.localeCompare(b.label);
  });
  return out.slice(0, max);
}

export function suggestionToItem(s: ItemSuggestion): TierItem {
  const item: TierItem = { id: uid(), label: s.label, imageUrl: s.imageUrl, kind: s.kind, refId: s.refId };
  // Only set optional keys when defined — Firestore setDoc rejects `undefined`.
  if (s.imageUrlFallback) item.imageUrlFallback = s.imageUrlFallback;
  return item;
}

export function makeCustomItem(label: string, imageUrl: string): TierItem {
  return { id: uid(), label: label.trim() || "Item", imageUrl: imageUrl.trim(), kind: "custom" };
}

/** Ordered, de-duplicated image URLs a tile should try, best first.
 *
 * For CARD items we re-derive the art from the live card DB (via refId), not just the
 * stored fields — lists saved before late 2026 carry URLs on a CDN that no longer
 * exists, and those are dropped here. Heroes/custom items just use whatever image
 * they carry. Empty/duplicate entries are dropped. */
export function itemImageSources(item: TierItem): string[] {
  const out: string[] = [];
  if (item.imageUrl) out.push(item.imageUrl);
  if (item.imageUrlFallback) out.push(item.imageUrlFallback);
  if (item.refId?.startsWith("card:")) {
    const card = getCardById(item.refId.slice(5));
    if (card?.imageUrl) out.push(card.imageUrl);
    if (card?.imageUrlFallback) out.push(card.imageUrlFallback);
  }
  return [...new Set(out.filter((url) => url && !isRetiredImageUrl(url)))];
}

/** A readable label from an image URL's filename, or a provided alt text. */
export function deriveItemLabel(url: string, alt?: string): string {
  if (alt && alt.trim()) return alt.trim().slice(0, 60);
  try {
    const file = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
    const name = file.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
    return name ? name.slice(0, 60) : "Card";
  } catch {
    return "Card";
  }
}

/** Build items from a native drag/paste DataTransfer — a card image dragged in
 *  from another tab (text/html <img> or a URL). Local files are handled by
 *  itemFromFile() separately (async). Returns [] when nothing usable is found. */
/** Max images accepted from a single drop/paste — bounds a "select-all → paste"
 *  that would otherwise flood the tray with avatars, icons, and tracking pixels. */
const MAX_TRANSFER_IMAGES = 16;

/** Actual image files in a drop/paste. Dragging an image from another tab exposes its
 *  bytes via `dataTransfer.items[].getAsFile()` in Chrome/Edge (and `.files` for OS/file
 *  drags) — grabbing those lets us EMBED the image, which always displays, instead of
 *  relying on the source URL (which won't load when the host blocks hotlinking). Must be
 *  called synchronously inside the drop/paste handler while the DataTransfer is live. */
export function collectImageFiles(dt: DataTransfer): File[] {
  const out: File[] = [];
  for (const f of Array.from(dt.files || [])) if (f.type.startsWith("image/")) out.push(f);
  if (!out.length && dt.items) {
    for (const it of Array.from(dt.items)) {
      if (it.kind === "file" && it.type.startsWith("image/")) {
        const f = it.getAsFile();
        if (f) out.push(f);
      }
    }
  }
  return out;
}

export function itemsFromTransfer(dt: DataTransfer): TierItem[] {
  const html = dt.getData("text/html");
  if (html) {
    const out: TierItem[] = [];
    const seen = new Set<string>();
    const re = /<img\b[^>]*?\bsrc=["']([^"']+)["'][^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) && out.length < MAX_TRANSFER_IMAGES) {
      const src = m[1];
      if (!/^https?:/i.test(src) || seen.has(src)) continue;
      seen.add(src);
      const alt = m[0].match(/\balt=["']([^"']*)["']/i)?.[1];
      out.push(makeCustomItem(deriveItemLabel(src, alt), src));
    }
    if (out.length) return out;
  }
  const uri = (dt.getData("text/uri-list") || dt.getData("text/plain") || "").trim();
  if (/^https?:\/\//i.test(uri)) return [makeCustomItem(deriveItemLabel(uri), uri)];
  return [];
}

/** Read an image File (pasted, dropped, or dragged from a tab — see collectImageFiles)
 *  into a SMALL webp data-URL item. We downscale (client-side canvas) so the embedded
 *  bytes can't bloat the Firestore doc (base64 of a full-res image easily exceeds the
 *  1MB limit). Embedding always displays; a source URL only loads if the host permits
 *  hotlinking, so we prefer bytes whenever the browser provides them. */
export function itemFromFile(file: File): Promise<TierItem> {
  const label = file.name.replace(/\.[a-z0-9]+$/i, "");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not load image"));
      img.onload = () => {
        // Big enough to stay crisp in the hover-zoom preview, small enough that many
        // pasted/dragged images still fit under the ~1MB Firestore doc cap.
        const MAX = 320;
        let w = img.width || MAX;
        let h = img.height || MAX;
        if (w > MAX || h > MAX) {
          if (w >= h) { h = Math.round((h * MAX) / w); w = MAX; }
          else { w = Math.round((w * MAX) / h); h = MAX; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(makeCustomItem(label, String(reader.result)));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(makeCustomItem(label, canvas.toDataURL("image/webp", 0.8)));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function makeTier(label: string): Tier {
  return { id: uid("t"), label, color: TIER_COLORS[0] };
}

// ── Firestore persistence ────────────────────────────────────────────────────

function tierListsCol() {
  return collection(db, "tierLists");
}

/** Create/overwrite a tier list. Owner-only per rules; public read for sharing. */
export async function saveTierList(list: TierListDoc): Promise<void> {
  await setDoc(doc(db, "tierLists", list.id), { ...list, updatedAt: new Date().toISOString() });
}

export async function getTierList(id: string): Promise<TierListDoc | null> {
  const snap = await getDoc(doc(db, "tierLists", id));
  return snap.exists() ? (snap.data() as TierListDoc) : null;
}

/** Public tier lists for the Discover directory, newest first. */
export async function listPublicTierLists(max = 60): Promise<TierListDoc[]> {
  const q = query(tierListsCol(), where("isPublic", "==", true), orderBy("updatedAt", "desc"), fbLimit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as TierListDoc);
}

/** Total placed+unplaced item count for a list (for directory cards). */
export function tierListItemCount(list: TierListDoc): number {
  return Object.keys(list.items || {}).length;
}

export interface PreviewImage {
  src: string;
  fallback?: string;
}

/** First N item images across tiers (top tiers first) for a directory thumbnail,
 *  each with its optional fallback art. */
export function tierListPreviewImages(list: TierListDoc, n = 6): PreviewImage[] {
  const out: PreviewImage[] = [];
  const push = (id: string) => {
    const it = list.items?.[id];
    const [src, fallback] = it ? itemImageSources(it) : [];
    if (src) out.push({ src, fallback });
  };
  for (const t of list.tiers || []) {
    for (const id of list.placement?.[t.id] || []) {
      push(id);
      if (out.length >= n) return out;
    }
  }
  for (const id of list.placement?.[POOL_ID] || []) {
    push(id);
    if (out.length >= n) break;
  }
  return out;
}

export async function listMyTierLists(ownerUid: string): Promise<TierListDoc[]> {
  const q = query(
    tierListsCol(),
    where("ownerUid", "==", ownerUid),
    orderBy("updatedAt", "desc"),
    fbLimit(50),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as TierListDoc);
}

export async function deleteTierList(id: string): Promise<void> {
  await deleteDoc(doc(db, "tierLists", id));
}
