"use client";
import { useEffect } from "react";

/**
 * On a phone, a page is on the screen one to three seconds before its code runs, and a button
 * pressed in that time did nothing. The script in the head (lib/early-taps.ts) remembers the
 * last one. This presses it again as soon as the page can react.
 */
export function EarlyTaps() {
  useEffect(() => {
    const early = window.fabEarly;
    if (!early) return;
    early.stop();
    // A moment later, so that a page can take over what was typed into its fields first
    const timer = setTimeout(() => {
      const { button } = early;
      early.button = undefined;
      button?.removeAttribute("data-tapped");
      if (button?.isConnected) button.click();
    });
    return () => clearTimeout(timer);
  }, []);
  return null;
}
