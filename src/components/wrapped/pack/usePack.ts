import { useCallback, useEffect, useRef, useState } from "react";
import type { WrappedStats } from "@/lib/wrapped";
import { buildWrappedCards, loadWrappedRanks, type WrappedCard } from "@/lib/wrapped-cards";
import { drawCardAssets, drawWrapper, forgetPaintings, loadPaintings } from "./art";
import type { Fonts } from "./canvas";
import { FlatPack } from "./flat";
import { loadFonts } from "./fonts";
import { followHand } from "./hand";
import { canEncode } from "./share";
import { Sharpness } from "./sharpness";
import type { Insets, PackView, Stage } from "./view";

export interface PackContents {
  year: string;
  stats: WrappedStats;
  playerName?: string;
  /** The player's first matches ever were in this year */
  firstYear?: boolean;
  /** Straight to this card, instead of the sealed pack */
  startAt?: WrappedCard["id"];
}

/** Cards that are written already, like the foil behind a friend's link */
export interface WrittenPack extends Pick<PackContents, "year" | "playerName" | "startAt"> {
  cards: WrappedCard[];
}

const HINT_MS = 5200;

/** What a phone does when the wrapper tears, and when the foil has turned over */
const BUZZ: Partial<Record<Stage, number[]>> = { tearing: [8, 22, 10, 22, 14, 30, 24], turning: [0, 750, 35] };
/** And when a big result comes up */
const BIG_BUZZ = [0, 620, 30, 60, 30, 60, 60];

/** A win rate shows from the start if it's one to be proud of. The player can change that. */
export const winRateOf = (pack: PackContents | WrittenPack) => "stats" in pack && pack.stats.record.winRate >= 50;

const loadScene = () =>
  import("./scene").then(
    (m) => m.PackScene,
    () => null,
  );
const scaleOf = () => (isPhone() ? 0.8 : 1);
/** For people who asked their device for less motion */
const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function cardsOf(contents: PackContents | WrittenPack, showWinRate: boolean) {
  if ("cards" in contents) return contents.cards;
  return buildWrappedCards(contents.stats, { ...contents, ranks: await loadWrappedRanks(contents.year), showWinRate });
}

/** Loads what a pack is drawn with, so it can show up at once: all of it, or only what the sealed
 *  one needs. */
export async function warmUp(contents: PackContents, onlySealed?: boolean) {
  const scene = isCalm() ? null : loadScene();
  const cards = await cardsOf(contents, winRateOf(contents));
  await Promise.all([
    scene,
    loadFonts(JSON.stringify([cards, contents.playerName])),
    loadPaintings({ ...contents, cards }, onlySealed),
    onlySealed ? null : canEncode(),
  ]);
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const isPhone = () => Math.min(window.innerWidth, window.innerHeight) < 640;

/** Prepares a pack and keeps it on the screen, inside of `element`. */
export function usePack(
  element: HTMLElement | null,
  contents: PackContents | WrittenPack,
  getInsets: () => Insets,
  onOpen: () => void,
) {
  // As it was when the pack was taken in the hand: an import meanwhile doesn't change the cards
  const [pack] = useState(contents);
  const [flat, setFlat] = useState(isCalm);
  const [now, setNow] = useState<{ stage: Stage | "loading"; index: number }>({ stage: "loading", index: 0 });
  const [cards, setCards] = useState<WrappedCard[]>([]);
  const [failed, setFailed] = useState(false);
  const [showWinRate, setShowWinRate] = useState(() => winRateOf(pack));
  /** Counts the drawings of the year card */
  const [edition, setEdition] = useState(0);
  const [view, setView] = useState<PackView | null>(null);
  const [fonts, setFonts] = useState<Fonts | null>(null);

  const place = useRef({
    stage: "loading" as Stage | "loading",
    index: 0,
    winRate: showWinRate,
    ready: false,
    wanted: false,
    /** The place of the card with the biggest result, if there is one */
    big: -1,
  });
  const calls = useRef({ getInsets, onOpen, forward: () => {} });

  const forward = useCallback(() => {
    if (!view) return;
    if (view.stage === "cards") view.next();
    else if (view.stage === "last") view.reveal();
    else if (view.stage === "sealed") {
      // The cards are still being drawn: it opens as soon as they are in it
      if (!place.current.ready) place.current.wanted = true;
      else view.open();
    }
  }, [view]);

  useEffect(() => {
    calls.current = { getInsets, onOpen, forward };
  });

  useEffect(() => {
    if (!element) return;
    const at = place.current;
    const scale = scaleOf();
    let gone = false;
    const sharpness = new Sharpness(window.devicePixelRatio || 1, element.clientWidth, element.clientHeight);
    let shown: PackView | undefined;
    const tidy: (() => void)[] = [];

    const addCanvas = () => {
      const canvas = document.createElement("canvas");
      canvas.className = "block h-full w-full object-contain";
      element.replaceChildren(canvas);
      return canvas;
    };
    /** Without insets, the room for the buttons stays as it is: it may be changing just then. */
    const fit = (insets?: Insets) => shown?.resize(element.clientWidth, element.clientHeight, sharpness.ratio, insets);

    const onStage = (stage: Stage, index: number) => {
      if (gone) return;
      if (at.stage === "sealed" && stage !== "sealed") calls.current.onOpen();
      const buzz = stage !== at.stage ? BUZZ[stage] : undefined;
      if (buzz) navigator.vibrate?.(buzz);
      else if (index === at.big && index > at.index) navigator.vibrate?.(BIG_BUZZ);
      Object.assign(at, { stage, index });
      setNow({ stage, index });
      if (sharpness.enter(stage === "done" ? "end" : "moving")) fit();
    };

    /** On its way as early as possible: it's the largest part, and it has to learn its effects. */
    const startScene = async () => {
      const Scene = await loadScene();
      if (!Scene || gone) return null;
      const canvas = addCanvas();
      canvas.addEventListener("webglcontextlost", () => {
        if (!gone) setFlat(true);
      });
      try {
        const scene = new Scene(canvas, onStage);
        shown = scene;
        return scene;
      } catch {
        // No 3D on this device
        return null;
      }
    };

    (async () => {
      const starting = flat ? null : startScene();
      const list = await cardsOf(pack, at.winRate);
      const drawn = { year: pack.year, playerName: pack.playerName, cards: list };
      void loadPaintings(drawn);
      const letters = await loadFonts(JSON.stringify([list, pack.playerName]));
      const [scene, wrapper] = await Promise.all([starting, drawWrapper(drawn, letters, scale)]);
      if (gone) return;
      scene?.wrap(wrapper);
      await scene?.ready();
      if (gone) return;
      shown ??= new FlatPack(addCanvas(), wrapper, onStage);
      const mine = shown;
      at.big = list.findIndex((c) => c.id === "big");
      setCards(list);
      setFonts(letters);
      setView(mine);
      // A card to start with, or where it was before the graphics card gave up
      const resume =
        at.stage === "loading" ? list.findIndex((c) => c.id === pack.startAt) : at.stage === "sealed" ? -1 : at.index;
      if (resume < 0) {
        at.stage = "sealed";
        setNow({ stage: "sealed", index: 0 });
      }
      const fill = () => fit(calls.current.getInsets());
      fill();
      const sizes = new ResizeObserver(fill);
      sizes.observe(element);
      tidy.push(
        () => sizes.disconnect(),
        followHand(element, mine, () => calls.current.forward()),
      );

      const start = () =>
        mine.start?.((ms) => {
          // Slow while the cards are being drawn doesn't mean slow
          if (at.ready && sharpness.took(ms)) fit();
        });
      if (resume < 0) start();

      for (let i = 0; i < list.length; i++) {
        const last = i === list.length - 1;
        // The year card is drawn at full size, because it's also the one on pictures
        const assets = await drawCardAssets(drawn, i, letters, last ? 1 : scale);
        if (gone) return;
        mine.addCard(assets, last);
        await wait();
      }
      await mine.ready?.();
      if (gone) return;
      at.ready = true;
      if (resume >= 0) {
        mine.skipTo(resume);
        start();
      } else if (at.wanted) mine.open();
      const hints = setInterval(() => mine.hint?.(), HINT_MS);
      const first = setTimeout(() => mine.hint?.(), 900);
      tidy.push(
        () => clearInterval(hints),
        () => clearTimeout(first),
      );
    })().catch((error) => {
      console.error("The pack didn't open", error);
      if (!gone) setFailed(true);
    });

    return () => {
      gone = true;
      at.ready = false;
      tidy.forEach((f) => f());
      shown?.dispose();
      forgetPaintings();
    };
  }, [pack, flat, element]);

  async function changeWinRate(show: boolean) {
    if (!view || !fonts) return;
    setShowWinRate(show);
    place.current.winRate = show;
    const list = await cardsOf(pack, show);
    const last = list.length - 1;
    view.changeCard(
      last,
      await drawCardAssets({ year: pack.year, playerName: pack.playerName, cards: list }, last, fonts, 1),
    );
    setCards(list);
    setEdition((n) => n + 1);
  }

  return { ...now, cards, view, fonts, failed, forward, showWinRate, changeWinRate, edition };
}
