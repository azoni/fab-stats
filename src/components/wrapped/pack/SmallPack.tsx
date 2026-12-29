"use client";
import { useEffect, useState } from "react";
import { StillPack } from "../StillPack";
import { drawFace, drawWrapper } from "./art";
import { shine, withFoil } from "./flat";
import { loadFonts } from "./fonts";
import { cardsOf, winRateOf, type PackContents } from "./usePack";

const SCALE = 0.32;

/** The sealed pack as it lies there, or the foil card that was in it. A picture beside a text. */
async function draw(contents: PackContents, opened: boolean): Promise<HTMLCanvasElement> {
  const cards = await cardsOf(contents, winRateOf(contents));
  const fonts = await loadFonts(JSON.stringify([cards, contents.playerName, contents.year]));
  const pack = { ...contents, cards };
  if (opened) {
    const last = cards.length - 1;
    return withFoil({
      front: await drawFace(pack, last, fonts, SCALE),
      foil: await drawFace(pack, last, fonts, SCALE, true),
    });
  }
  const { front } = await drawWrapper(pack, fonts, SCALE);
  const ctx = front.getContext("2d")!;
  ctx.resetTransform();
  shine(ctx, 0, 0, front.width, front.height);
  return front;
}

export function SmallPack({ contents, opened }: { contents: PackContents; opened: boolean }) {
  const [drawn, setDrawn] = useState<HTMLCanvasElement | "failed" | null>(null);

  useEffect(() => {
    let current = true;
    draw(contents, opened).then(
      (picture) => current && setDrawn(picture),
      () => current && setDrawn("failed"),
    );
    return () => {
      current = false;
    };
  }, [contents, opened]);

  if (drawn === "failed") return <StillPack />;
  return (
    <span
      ref={(element) => {
        if (element && drawn) element.replaceChildren(drawn);
      }}
      className={`absolute left-3 top-4 block w-[92%] -rotate-6 drop-shadow-[0_10px_14px_rgba(0,0,0,0.55)] transition-opacity duration-500 sm:left-5 sm:w-full [&>canvas]:block [&>canvas]:h-auto [&>canvas]:w-full ${drawn ? "opacity-100" : "opacity-0"}`}
    />
  );
}
