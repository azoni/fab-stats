"use client";
import { useSyncExternalStore } from "react";

const touch = () => window.matchMedia("(pointer: coarse)");

/** Whether somebody points with a finger rather than a mouse, and so has no keys to type on. */
export const useTouchScreen = (): boolean =>
  useSyncExternalStore(
    (changed) => {
      const query = touch();
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => touch().matches,
    () => false,
  );
