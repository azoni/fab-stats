"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";

const CHANGED = "fab-stats-address";

function subscribe(listener: () => void) {
  const page = window.location.pathname;
  const onBack = () => {
    // Back to another page: that one is on its way, and its address isn't meant for this one
    if (window.location.pathname === page) listener();
  };
  window.addEventListener("popstate", onBack);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("popstate", onBack);
    window.removeEventListener(CHANGED, listener);
  };
}

/**
 * What stands behind the "?" in the address, for pages that keep their filters there.
 * Unlike useSearchParams this is up to date at once. That one follows a moment later, and
 * React puts the old value back into the field in between: a date could not be typed in.
 */
export function useAddress(): URLSearchParams {
  const routed = useSearchParams();
  useEffect(() => {
    // A link to the same page, for example without the filters
    window.dispatchEvent(new Event(CHANGED));
  }, [routed]);
  const query = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => new URLSearchParams(query), [query]);
}

/** Puts new filters into the address of this page. `replace`: without a step for the Back button. */
export function changeAddress(params: URLSearchParams, replace = false) {
  const url = new URL(window.location.href);
  url.search = params.toString();
  if (url.href === window.location.href) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", url);
  window.dispatchEvent(new Event(CHANGED));
}
