/**
 * How much a result counts, and what to call it. The Top 8 of a Calling is more than a win at a
 * Skirmish, and it should be named: "Top 8 at Calling Rotterdam".
 *
 * `computeBigFinishes()` in stats.ts finds a player's results.
 */
import { FINISH_LABEL, type Finish } from "./placements";

/** How far a player got. The second day of a large event is something, too, without a cut. */
export type Result = Finish | "day2";

export interface BigFinish {
  result: Result;
  eventType: string;
  /** "Calling Rotterdam" */
  event: string;
  /** As GEM has it: "CALLING: ROTTERDAM 2026" */
  eventName: string;
  date: string;
  format: string;
  hero?: string;
  wins: number;
  losses: number;
  draws: number;
  score: number;
}

export const RESULT_LABEL: Record<Result, string> = { ...FINISH_LABEL, day2: "Day 2" };

/** For the share cards */
export const RESULT_TAGLINE: Record<Result, string> = {
  champion: "Standing at the top.",
  finalist: "So close to glory.",
  top4: "Among the best.",
  top8: "Making their mark.",
  day2: "Still in it on day two.",
};

/** What a win is worth at each kind of event. Anything else is a smaller one. */
const WORTH: Record<string, number> = {
  Worlds: 100,
  "Pro Tour": 90,
  "The Calling": 60,
  Nationals: 56,
  "Battle Hardened": 35,
  "Path to Pro Tour": 30,
  // Beside a Calling it's a large one, but stores hold some, too
  Showdown: 24,
  Battlegrounds: 20,
  ProQuest: 15,
  "Road to Nationals": 15,
  Championship: 10,
  Skirmish: 10,
  "Super Armory": 8,
};
const SMALLER = 5;

/** How much of that is left for getting this far */
const PART: Record<Result, number> = { champion: 1, finalist: 0.8, top4: 0.65, top8: 0.5, day2: 0.27 };

/** With one decimal, like the numbers it's compared with */
export const finishScore = (result: Result, eventType: string) =>
  Math.round((WORTH[eventType] ?? SMALLER) * PART[result] * 10) / 10;

/** As much as winning a ProQuest, or more: that's a big one. */
export const isBig = (score: number) => score >= WORTH.ProQuest;

/** How grand its celebration is: from a win at a ProQuest, 0, to one at a Calling or beyond, 1 */
export const grandeurOf = ({ score }: Pick<BigFinish, "score">) =>
  Math.min(Math.max((score - WORTH.ProQuest) / (WORTH["The Calling"] - WORTH.ProQuest), 0), 1);

/** "11–4", or "9–4–1" with a draw */
export const recordOf = ({ wins, losses, draws }: Pick<BigFinish, "wins" | "losses" | "draws">) =>
  [wins, losses, draws].filter((n, i) => i < 2 || n > 0).join("–");

/** "9–4–1 with Oscilio" */
export const recordWithHero = (finish: Pick<BigFinish, "wins" | "losses" | "draws" | "hero">) => {
  const hero = finish.hero && finish.hero !== "Unknown" && finish.hero.split(",")[0];
  return `${recordOf(finish)}${hero ? ` with ${hero}` : ""}`;
};

// ── Names ──

/** What an event is called without its place, and in a sentence */
const PLAIN: Record<string, [name: string, inSentence: string]> = {
  Worlds: ["World Championship", "the World Championship"],
  "Pro Tour": ["Pro Tour", "the Pro Tour"],
  "The Calling": ["The Calling", "a Calling"],
  Nationals: ["Nationals", "Nationals"],
  "Battle Hardened": ["Battle Hardened", "a Battle Hardened"],
  "Path to Pro Tour": ["Path to the Pro Tour", "the Path to the Pro Tour"],
  Showdown: ["Showdown", "a Showdown"],
  Battlegrounds: ["Battlegrounds", "a Battlegrounds"],
  ProQuest: ["ProQuest", "a ProQuest"],
  "Road to Nationals": ["Road to Nationals", "a Road to Nationals"],
};

/** The large events carry the name of the place they are in. A ProQuest carries the name of the
 *  store, and that is nobody's business. */
const TOURING: Record<string, { word: RegExp; name: string }> = {
  "The Calling": { word: /\bcalling\b/i, name: "Calling" },
  "Pro Tour": { word: /\bpro tour\b/i, name: "Pro Tour" },
  "Battle Hardened": { word: /\bbattle ?hardened\b/i, name: "Battle Hardened" },
  Showdown: { word: /\bshowdown\b/i, name: "Showdown" },
};

/** What else stands in a title: formats, days, series. Everything from "hosted by" on is a store. */
const NOT_A_PLACE = new RegExp(
  [
    /\([^)]*\)?/,
    /\b(?:hosted|presented|presents|sponsored|by)\b.*/,
    /\b(?:the )?calling\b|\bpro tour\b|\bbattle ?hardened\b|\bshowdown\b|\bworld tour\b|\bscg con\b|\bldxp\b/,
    /\bclassic constructed\b|\bsilver age\b|\bliving legend\b|\bultimate pit fight\b|\bcommoner\b|\bblitz\b|\bsealed\b|\bdraft\b/,
    /\b(?:main )?event\b|\bopen\b|\bqualif\w*/,
    /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:sat|sun|fri)\b/,
    /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b/,
  ]
    .map((part) => part.source)
    .join("|"),
  "gi",
);

const LONGEST_PLACE = 24;

/** The first words that can be a place: "Rotterdam" from ": ROTTERDAM 2026 - Classic Constructed" */
function placeIn(words: string): string {
  const place = words
    .replace(NOT_A_PLACE, "|")
    .split(/[^\p{L}\p{M}'’. ]+/u)
    .map((part) => part.trim())
    .find((part) => /\p{L}{3}/u.test(part));
  if (!place || place.length > LONGEST_PLACE) return "";
  return place.replace(/\p{L}{3,}/gu, (word) =>
    word === word.toUpperCase() && !/^(USA|NYC)$/.test(word) ? word[0] + word.slice(1).toLowerCase() : word,
  );
}

/** "Calling Rotterdam", "Chile Nationals", or only "ProQuest". Smaller events keep their name. */
export function shortEventName(eventType: string, eventName: string): string {
  const plain = PLAIN[eventType]?.[0] ?? eventName;
  if (eventType === "Nationals") {
    // "National Championship 2026 - Chile", as GEM calls them, or "US National Championship"
    const country =
      /\bnational championships?\s*(?:\d{4})?\s*[-–]\s*([\p{L}\p{M} ]+)/iu
        .exec(eventName)?.[1]
        .replace(/\bregion\b/i, "")
        .replace(/^united kingdom/i, "UK")
        .trim() ?? /\b(US|UK)\b/.exec(eventName)?.[1];
    return country && country.length <= LONGEST_PLACE ? `${country} ${plain}` : plain;
  }
  const own = TOURING[eventType];
  if (!own) return plain;
  // A Battle Hardened beside a Calling is where the Calling is.
  for (const { word } of [own, TOURING["The Calling"], TOURING["Pro Tour"]]) {
    const at = word.exec(eventName);
    const place = at && placeIn(eventName.slice(at.index + at[0].length));
    if (place) return `${own.name} ${place}`;
  }
  return plain;
}

const inSentence = ({ eventType, event }: Pick<BigFinish, "eventType" | "event">) =>
  PLAIN[eventType]?.[0] === event ? PLAIN[eventType][1] : event;

/** "Top 8 at Calling Rotterdam", "Won a ProQuest" */
export const finishLine = (finish: Pick<BigFinish, "result" | "eventType" | "event">) =>
  finish.result === "champion"
    ? `Won ${inSentence(finish)}`
    : `${RESULT_LABEL[finish.result]} at ${inSentence(finish)}`;

/** The same, said to the player */
export function finishSentence(finish: Pick<BigFinish, "result" | "eventType" | "event">): string {
  const event = inSentence(finish);
  if (finish.result === "champion") return `You won ${event}.`;
  if (finish.result === "finalist") return `You played the final of ${event}.`;
  return `You made ${RESULT_LABEL[finish.result]} at ${event}.`;
}
