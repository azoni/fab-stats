import { EB_Garamond } from "next/font/google";
import type { Fonts } from "./canvas";

// No list of weights, for the same reason as in the root layout
const garamond = EB_Garamond({ subsets: ["latin"], style: ["normal", "italic"], preload: false });

const PATIENCE_MS = 5000;

/** A canvas doesn't wait for fonts, so they are loaded before anything is drawn: with the letters
 *  of these words, because every alphabet is a file of its own. */
export async function loadFonts(words: string): Promise<Fonts> {
  const title = getComputedStyle(document.body).getPropertyValue("--font-cinzel").trim() || "serif";
  const text = garamond.style.fontFamily;
  const faces = [
    `700 40px ${title}`,
    `800 40px ${title}`,
    `900 40px ${title}`,
    `500 40px ${text}`,
    `600 40px ${text}`,
    `800 40px ${text}`,
    `italic 500 40px ${text}`,
  ];
  // Without them it's drawn with the next fonts in the list
  await Promise.race([
    Promise.allSettled(faces.map((face) => document.fonts.load(face, words))),
    new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)),
  ]);
  return { title, text };
}
