"use client";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Packing } from "./Packing";
import type { PackContents } from "./pack/usePack";
import type { WrappedPackProps } from "./pack/WrappedPack";

const loadWindow = () => import("./pack/WrappedPack").then((m) => m.WrappedPack);

/** Loads a pack ahead, so that it's there at once when it's opened: all of it, or only what the
 *  sealed one needs. */
export const preparePack = (contents: PackContents, onlySealed?: boolean) =>
  Promise.all([loadWindow(), import("./pack/usePack").then((m) => m.warmUp(contents, onlySealed))]);

/** The window of a pack. It brings 3D and all the drawing along, so it's only loaded when it's needed. */
export function LazyPack(props: WrappedPackProps) {
  const [Window, setWindow] = useState<ComponentType<WrappedPackProps> | null>(null);
  const close = useRef(props.onClose);
  useEffect(() => {
    close.current = props.onClose;
  });

  useEffect(() => {
    let current = true;
    loadWindow().then(
      (loaded) => current && setWindow(() => loaded),
      () => {
        if (!current) return;
        // The page stays as it is and says so
        toast.error("The pack didn't load. Check your connection and reload the page.", { id: "pack-trouble" });
        close.current();
      },
    );
    return () => {
      current = false;
    };
  }, []);

  if (Window) return <Window {...props} />;
  return (
    <Packing
      className="flex"
      out={
        <button type="button" onClick={props.onClose} aria-label="Close">
          <X className="h-6 w-6" />
        </button>
      }
    />
  );
}
