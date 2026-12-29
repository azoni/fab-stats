import { useSyncExternalStore } from "react";
import { getWrappedSeason } from "./wrapped";

/** What became of the pack of a year on this device. Null: nobody looked yet. */
export type PackState =
  /** Too few matches for one */
  | "none"
  /** It was shown and left closed. */
  | "seen"
  | "opened";

const keyOf = (year: string) => `fab-wrapped-pack-${year}`;
const here = new Map<string, PackState>();
const listeners = new Set<() => void>();

export function packState(year: string): PackState | null {
  const known = here.get(year);
  if (known) return known;
  try {
    return localStorage.getItem(keyOf(year)) as PackState | null;
  } catch {
    // What can't be remembered mustn't open by itself: it would at every visit
    return "seen";
  }
}

export function setPackState(year: string, state: PackState) {
  here.set(year, state);
  try {
    localStorage.setItem(keyOf(year), state);
  } catch {
    // Then it's only known until the page is closed
  }
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export const usePackState = (year: string | null) =>
  useSyncExternalStore(
    subscribe,
    () => (year ? packState(year) : null),
    () => null,
  );

/** The pack of this season was opened on this device. */
export function isPackOpen(): boolean {
  const year = getWrappedSeason();
  return !!year && packState(year) === "opened";
}

/** This player has too few matches for a pack, so the news needn't wait for it any longer. */
export function noPack(year = getWrappedSeason()) {
  if (year && packState(year) === null) setPackState(year, "none");
}

/** A pack may open by itself on this page. It goes before the news. */
export function mayPackOpen(): boolean {
  const year = getWrappedSeason();
  if (!year || !document.documentElement.hasAttribute("data-known")) return false;
  const { pathname } = window.location;
  // Once on the home page, on its own page until it's open
  return pathname === "/" ? packState(year) === null : pathname.startsWith("/wrapped") && packState(year) !== "opened";
}
