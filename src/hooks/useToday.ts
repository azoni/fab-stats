"use client";

import { useSyncExternalStore } from "react";
import { getTodayDateStr } from "@/lib/games/date";

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 10_000);
  // Timers stand still while a phone is asleep
  document.addEventListener("visibilitychange", listener);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", listener);
  };
}

function timeLeft() {
  const minutes = Math.ceil((Date.parse(getTodayDateStr()) + 86_400_000 - Date.now()) / 60_000);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** The day whose puzzles are up, as YYYY-MM-DD. Changes at midnight UTC while the page is open. Empty in the HTML. */
export const useToday = () => useSyncExternalStore(subscribe, getTodayDateStr, () => "");

/** How long these puzzles are up, for example "5h 12m". Empty in the HTML. */
export const useTimeLeft = () => useSyncExternalStore(subscribe, timeLeft, () => "");
