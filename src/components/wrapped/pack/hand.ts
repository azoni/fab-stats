import type { PackView } from "./view";

/** Pixels until a tap becomes a pull or a swipe */
const SLOP = 8;
/** How far a card has to go to fly away: this far, or quickly */
const FAR = 70;
const QUICK_PX = 24;
const QUICK_MS = 260;
/** Degrees that a phone has to lean for the full tilt */
const LEAN = 28;

/** Follows a finger or a mouse on the pack, and how the phone is held: tilts it, pulls the strip,
 *  throws cards away and gets them back. A tap is the same as the button. Returns how to let go. */
export function followHand(element: HTMLElement, view: PackView, onForward: () => void): () => void {
  let from: { id: number; x: number; y: number; at: number; strip: number | null; moved: boolean } | null = null;

  const place = (e: PointerEvent) => {
    const box = element.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, w: box.width, h: box.height };
  };

  const down = (e: PointerEvent) => {
    if (from || e.button !== 0) return;
    const { x, y } = place(e);
    from = {
      id: e.pointerId,
      x,
      y,
      at: e.timeStamp,
      strip: view.stage === "sealed" ? (view.stripAt?.(x, y) ?? null) : null,
      moved: false,
    };
    element.setPointerCapture(e.pointerId);
  };

  const move = (e: PointerEvent) => {
    const { x, y, w, h } = place(e);
    view.point?.((x / w) * 2 - 1, 1 - (y / h) * 2);
    if (!from || e.pointerId !== from.id) return;
    const dx = x - from.x;
    if (!from.moved && Math.hypot(dx, y - from.y) < SLOP) return;
    from.moved = true;
    if (from.strip === null) return view.drag?.(dx);
    // Started on the left, the strip stays under the finger. From anywhere else it opens as far as the finger goes.
    const now = view.stripAt?.(x, from.y) ?? 0;
    view.pull?.(from.strip < 0.35 ? now : Math.abs(now - from.strip) * 1.2);
  };

  const up = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    const { strip, moved, at, x } = from;
    from = null;
    if (e.pointerType !== "mouse") view.point?.(0, 0);
    if (strip !== null && moved) {
      if (view.letGo?.()) onForward();
      return;
    }
    if (e.type === "pointercancel") return view.release?.();
    const dx = place(e).x - x;
    const far = Math.abs(dx) > FAR || (Math.abs(dx) > QUICK_PX && e.timeStamp - at < QUICK_MS);
    // To the left like turning a page, to the right back again. A wrapper opens both ways.
    if (!moved || (far && (dx < 0 || view.stage === "sealed"))) onForward();
    else if (far && view.index > 0) view.prev();
    else view.release?.();
  };

  const leave = () => {
    if (!from) view.point?.(0, 0);
  };

  // An iPhone would ask for permission first. That's not worth a question.
  const asks = "DeviceOrientationEvent" in window && "requestPermission" in DeviceOrientationEvent;
  let held: { beta: number; gamma: number } | null = null;
  const lean = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null || from) return;
    held ??= { beta, gamma };
    // However it's held for a while becomes the middle
    held.beta += (beta - held.beta) * 0.01;
    held.gamma += (gamma - held.gamma) * 0.01;
    view.point?.((gamma - held.gamma) / LEAN, (held.beta - beta) / LEAN);
  };

  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  element.addEventListener("pointerleave", leave);
  if (!asks) window.addEventListener("deviceorientation", lean);
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", up);
    element.removeEventListener("pointerleave", leave);
    window.removeEventListener("deviceorientation", lean);
  };
}
