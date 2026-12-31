"use client";
import { useEffect } from "react";

declare global {
  interface Window {
    /** Set by the script in the head of every page (layout.tsx) */
    fabEarly?: { button?: HTMLButtonElement; stop: () => void };
  }
}

/**
 * On a phone, a page is on the screen one to three seconds before its code runs, and a button
 * pressed in that time did nothing. The script in the head remembers the last one. This presses
 * it again as soon as the page can react.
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
