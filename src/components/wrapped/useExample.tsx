"use client";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { EXAMPLE_NAME, EXAMPLE_YEAR } from "@/lib/wrapped-example";
import { LazyPack, preparePack } from "./LazyPack";
import { Packing } from "./Packing";

/** The address knows whether the example is open. So a link can lead straight to it, "back" closes
 *  it, and a tap counts before the page's code is there: the browser shows the part of the page with
 *  this name by itself. */
const EXAMPLE = "example";

function subscribe(tell: () => void) {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
}
const isExample = () => window.location.hash === `#${EXAMPLE}`;
const never = () => false;

/** Only the browser's own steps announce themselves. */
const announce = () => window.dispatchEvent(new HashChangeEvent("hashchange"));

function openExample() {
  window.history.pushState(null, "", `#${EXAMPLE}`);
  announce();
}
function closeExample() {
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", pathname + search);
  announce();
}

const savesData = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** A pack with made-up numbers, for people without one: the link that opens it, and its window. */
export function useExample(
  /** Null outside December and January: then it's about any year */
  year: string | null,
  /** Where to get a pack of one's own */
  href: string,
  /** Most people here want to see it, so it's ready when they tap */
  ahead?: boolean,
) {
  const { loading } = useAuth();
  const open = useSyncExternalStore(subscribe, isExample, never);
  const contents = useMemo(
    () => ({
      year: year ?? EXAMPLE_YEAR.dateRange.first.slice(0, 4),
      stats: EXAMPLE_YEAR,
      playerName: EXAMPLE_NAME,
    }),
    [year],
  );
  const prepare = useCallback(() => {
    // If it doesn't work now, it's loaded when it's opened
    if (!savesData()) preparePack(contents, true).catch(() => {});
  }, [contents]);

  // Next.js puts the address of the page back when it starts. The browser still knows about the tap.
  useEffect(() => {
    if (isExample() || !document.querySelector(`#${EXAMPLE}:target`)) return;
    window.history.replaceState(window.history.state, "", `#${EXAMPLE}`);
    announce();
  }, []);

  useEffect(() => {
    if (!ahead || loading) return;
    if (document.readyState === "complete") return prepare();
    window.addEventListener("load", prepare, { once: true });
    return () => window.removeEventListener("load", prepare);
  }, [ahead, loading, prepare]);

  return {
    link: {
      href: `#${EXAMPLE}`,
      onPointerEnter: prepare,
      onFocus: prepare,
      onClick: (e: React.MouseEvent) => {
        if (loading || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        openExample();
      },
    },
    window: loading ? (
      <Packing
        id={EXAMPLE}
        className="hidden target:flex"
        out={
          <a href="#" aria-label="Close">
            <X className="h-6 w-6" />
          </a>
        }
      />
    ) : (
      open && <LazyPack {...contents} example={{ href }} onClose={closeExample} />
    ),
  };
}
