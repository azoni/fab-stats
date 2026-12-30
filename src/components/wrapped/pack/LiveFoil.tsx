"use client";
import { useEffect, useMemo, useState } from "react";
import { LINK_PICTURE_SIZE, toYearCard, type SharedFoil } from "@/lib/wrapped-link";
import css from "../friend-foil.module.css";
import { LINK_PICTURE_MARGIN } from "./share";
import { usePack } from "./usePack";

const nothing = () => {};

/** A foil from a pack as a part of the page: it leans towards the mouse, or as the phone is held. */
export function LiveFoil({ foil }: { foil: SharedFoil }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const contents = useMemo(
    () => ({ year: foil.year, playerName: foil.name, cards: [toYearCard(foil)], startAt: "year" as const }),
    [foil],
  );
  const { stage, view } = usePack(
    host,
    contents,
    () => {
      // As large as in the picture that lies there until now
      const margin = ((host?.clientHeight ?? 0) * LINK_PICTURE_MARGIN) / LINK_PICTURE_SIZE.h;
      return { top: margin, bottom: margin, left: 0, right: 0 };
    },
    nothing,
  );

  const there = stage === "done";

  // It takes the place of the picture without a jump, and only then it moves.
  useEffect(() => {
    if (there) view?.wake?.(0.9);
  }, [there, view]);

  // Nothing is drawn while nobody sees it
  useEffect(() => {
    if (!host || !view) return;
    let resting = false;
    const watch = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting !== resting) return;
      resting = !isIntersecting;
      if (resting) view.stop?.();
      else view.start?.();
    });
    watch.observe(host);
    return () => watch.disconnect();
  }, [host, view]);

  return <div ref={setHost} className={`${css.live} ${there ? css.there : ""}`} />;
}
