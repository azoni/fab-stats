import { EB_Garamond } from "next/font/google";
import type { Fonts } from "./canvas";
import caudex from "./caudex/caudex.module.css";

// No list of weights, for the same reason as in the root layout
const garamond = EB_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-pack-text",
  preload: false,
});

/** Letters from an old print shop. The only weight that's used is the bold one. */
const TITLE = "Caudex, Georgia, serif";

/** The same letters for the page around the cards */
export const packFonts = `${caudex.caudex} ${garamond.variable}`;

const PATIENCE_MS = 5000;

/** A canvas doesn't wait for fonts, so they are loaded before anything is drawn: with the letters
 *  of these words, because every alphabet is a file of its own. */
export async function loadFonts(words: string): Promise<Fonts> {
  const text = garamond.style.fontFamily;
  const faces = [`700 40px ${TITLE}`, `500 40px ${text}`, `italic 500 40px ${text}`];
  // Without them it's drawn with the next fonts in the list
  await Promise.race([
    Promise.allSettled(faces.map((face) => document.fonts.load(face, words))),
    new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)),
  ]);
  return { title: TITLE, text };
}
