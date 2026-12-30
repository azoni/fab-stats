import type { Rarity } from "@/lib/wrapped-cards";
import type { Image } from "./canvas";
import type { Picture } from "./picture";

/** What a card is made of in 3D */
export interface CardLayers {
  picture: Picture;
  /** The print, one color for every ink */
  plates: HTMLCanvasElement;
  /** Where the painting ends and the ink begins */
  fade: [number, number];
}

/** What a big result is celebrated with when its card comes up */
export interface Honor {
  /** The color of the event */
  color: string;
  /** How big it is, 0 to 1 */
  size: number;
  won: boolean;
}

export interface CardAssets {
  /** The whole card in one drawing */
  flat(): HTMLCanvasElement;
  layers(): CardLayers;
  /** The colors of the painting, tiny: they're only seen as light on the wall */
  backdrop: HTMLCanvasElement;
  rarity?: Rarity;
  /** Printed on cold foil */
  foil: boolean;
  honor?: Honor;
}

export interface WrapperAssets {
  flat(): HTMLCanvasElement;
  /** The print, and the places for the gold on it */
  layers(): { print: HTMLCanvasElement; gold: HTMLCanvasElement };
  /** How the wrapper is creased, in four tiles: slopes, folds and height */
  film: Image;
  /** What every card of the pack has on its back: painted, or only the places for the gold */
  back(): HTMLCanvasElement;
  backPlate(): HTMLCanvasElement;
  backdrop: HTMLCanvasElement;
}

/** Sealed, then the cards one by one. The last one lies face down until it's turned over. */
export type Stage = "sealed" | "tearing" | "cards" | "last" | "turning" | "done";

/** Room for the buttons around the pack, in pixels */
export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** A pack on the screen: in 3D (`scene.ts`), or flat where that doesn't work (`flat.ts`). */
export interface PackView {
  readonly stage: Stage;
  readonly index: number;
  /** In the order they come out. They can come later than the wrapper. */
  addCard(card: CardAssets, last: boolean): void;
  changeCard(i: number, card: CardAssets): void;
  resize(w: number, h: number, ratio: number, insets?: Partial<Insets>): void;
  /** Changed smoothly */
  setInsets(insets: Partial<Insets>): void;
  open(): void;
  next(): void;
  prev(): void;
  /** Turns the last card over */
  reveal(): void;
  /** Everything back into the wrapper */
  seal(): void;
  skipTo(i: number): void;
  /** The year card in a picture of this size */
  picture(w: number, h: number, insets: Insets): Promise<HTMLCanvasElement>;
  dispose(): void;

  // What only a pack in 3D can do

  /** Over when nothing that was added so far makes it stand still any more. */
  ready?(): Promise<void>;
  /** Draws all the time, until it's stopped. Tells how long each picture took. */
  start?(onFrame?: (ms: number) => void): void;
  stop?(): void;
  /** Stands as it does in pictures, and moves on from there after this many seconds */
  wake?(after: number): void;
  /** Where a finger, a mouse or the tilted phone points, -1 to 1 */
  point?(x: number, y: number): void;
  /** Light passes over the wrapper, and a corner lifts a little: here is where to pull. */
  hint?(): void;
  /** How far along the strip this point of the canvas is, 0 left to 1 right. Null: it isn't on the strip. */
  stripAt?(x: number, y: number): number | null;
  /** The strip follows the finger. It only ever opens further. */
  pull?(to: number): void;
  /** Let go of the strip. True: that was far enough to open the pack. Otherwise it goes back. */
  letGo?(): boolean;
  /** Follows the finger, this many pixels: to the left the top card, to the right the one before it. */
  drag?(pixels: number): void;
  /** Let go of the card too early: it goes back. */
  release?(): void;
  film?(w: number, h: number, insets: Insets): Film;
}

/** The whole story in a few seconds: `at` draws a moment of it. */
export interface Film {
  duration: number;
  at(seconds: number): HTMLCanvasElement;
  /** How clearly the line below shows, 0 to 1. It makes way while the wrapper falls and the foil turns. */
  line(seconds: number): number;
  /** Back to the year card on the screen, unless the pack was sealed again or closed meanwhile */
  end(): void;
}

export type OnStage = (stage: Stage, index: number) => void;
