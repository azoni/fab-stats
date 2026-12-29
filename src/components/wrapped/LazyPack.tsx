"use client";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import type { WrappedPackProps } from "./pack/WrappedPack";

/** Its code didn't arrive. The page stays as it is and says so. */
function NotLoaded({ onClose }: WrappedPackProps) {
  useEffect(() => {
    toast.error("The pack didn't load. Check your connection and reload the page.", { id: "pack-trouble" });
    onClose();
  }, [onClose]);
  return null;
}

/** The window of a pack. It brings 3D and all the drawing along, so it's only loaded when it opens. */
export const LazyPack = dynamic<WrappedPackProps>(
  () =>
    import("./pack/WrappedPack").then(
      (m) => m.WrappedPack,
      () => NotLoaded,
    ),
  {
    ssr: false,
    loading: () => <div className="fixed inset-0 z-[70] bg-[#080604]" />,
  },
);
