/**
 * How far a player got in the cut of an event. One answer for every page: the event
 * card, the bracket, the share image and the stored finishes each worked it out their
 * own way, and most of them called every cut "Top 8". Firebase-free on purpose.
 */
import type { MatchRecord } from "@/types";
import { splitNotes } from "./match-notes";

export type Finish = "champion" | "finalist" | "top4" | "top8";

export const FINISH_LABEL: Record<Finish, string> = {
  champion: "Champion",
  finalist: "Finalist",
  top4: "Top 4",
  top8: "Top 8",
};

type Played = Pick<MatchRecord, "notes" | "result">;

/**
 * Which round of the cut a match was: 1 for the first one, 0 when the label only says
 * that it was the cut ("Playoff"), null for everything before it.
 */
function cutRound(match: Played): number | null {
  const round = splitNotes(match.notes).round.replace(/^Round\b\s*/i, "").trim();
  const numbered = /^P(\d+)$/i.exec(round);
  if (numbered) return Number(numbered[1]);
  if (/^Playoffs?$/i.test(round)) return 0;
  if (/^(Quarter.*|Top\s*8)$/i.test(round)) return 1;
  if (/^(Semi.*|Top\s*4)$/i.test(round)) return 2;
  if (/^(Grand\s+)?Finals?$/i.test(round)) return 3;
  return null;
}

const wentOn = (match: Played) => match.result === "win" || match.result === "bye";

/**
 * The finish, or null when the event had no cut. GEM doesn't say how many players
 * made it, so a loss counts from the last eight: in a cut to four, losing the first
 * match shows as "Top 8". A finish can be better than shown here, never worse.
 */
export function cutFinish(matches: Played[]): Finish | null {
  const cut = matches.flatMap((match) => {
    const round = cutRound(match);
    return round === null ? [] : [{ round, on: wentOn(match), won: match.result === "win" }];
  });
  if (cut.length === 0) return null;

  const on = cut.filter((c) => c.on).length;
  const out = cut.length - on;
  if (out === 0) return cut.some((c) => c.won) ? "champion" : "top8";

  let reached = 1;
  for (const c of cut) if (c.round) reached = Math.max(reached, c.on ? c.round + 1 : c.round);
  if (cut.some((c) => !c.round)) {
    // Without numbers the wins say how far it went. Whoever goes out of a cut to eight has
    // won two matches of it at most; any more come from a second event of that name and day.
    reached = Math.max(reached, on > 2 * out ? 4 : 1 + Math.ceil(on / out));
  }
  if (reached > Math.max(3, ...cut.map((c) => c.round))) return "champion";
  return reached >= 3 ? "finalist" : reached === 2 ? "top4" : "top8";
}

export type CutStage = "Top 8" | "Top 4" | "Finals" | "Playoff";
const STAGES: CutStage[] = ["Top 8", "Top 4", "Finals"];
const LAST_STAGE: Record<Finish, number> = { top8: 0, top4: 1, finalist: 2, champion: 2 };

/**
 * The matches of the cut in the order they were played, counted back from the finish.
 * Without numbers nobody can tell which win came first, so two or more just say "Playoff".
 */
export function cutStages<T extends Played>(matches: T[]): { match: T; stage: CutStage }[] {
  const finish = cutFinish(matches);
  if (!finish) return [];
  const cut = matches.flatMap((match) => {
    const round = cutRound(match);
    return round === null ? [] : [{ match, round }];
  });
  const numbered = cut.every((c) => c.round);
  // Whoever loses is out, so without numbers the loss comes last.
  cut.sort((a, b) => (numbered ? a.round - b.round : Number(!wentOn(a.match)) - Number(!wentOn(b.match))));
  const last = Math.max(...cut.map((c) => c.round));
  const unclear = !numbered && cut.filter((c) => wentOn(c.match)).length > 1;
  return cut.map(({ match, round }, i) => {
    const before = numbered ? last - round : cut.length - 1 - i;
    const known = unclear && wentOn(match) ? undefined : STAGES[LAST_STAGE[finish] - before];
    return { match, stage: known ?? "Playoff" };
  });
}
