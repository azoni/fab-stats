"use client";
import { useSyncExternalStore } from "react";
import { readDevice, type Device } from "@/lib/device";

let device: Device | undefined;
const neverChanges = () => () => {};

/** Null only in the page's HTML, which is the same for everybody, and until the page's code runs. */
export const useDevice = (): Device | null =>
  useSyncExternalStore(
    neverChanges,
    () => (device ??= readDevice(navigator)),
    () => null,
  );
