import type { MatchRecord } from "@/types";
import { groupByOpponent, normalizeOpponentName, type OpponentGroup } from "./opponent-groups";

/**
 * The Versus page compares two match histories. That needs opponents' names and
 * GEM IDs, which stay on the server, so netlify/functions/player-matches.mts
 * does the comparing and the page only gets the outcome. Firebase-free on purpose.
 */

/** How to recognize a player in somebody else's match records. */
export interface VersusPlayer {
  gemId?: string;
  displayName?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
}

export interface HeadToHead {
  p1Wins: number;
  p2Wins: number;
  draws: number;
  total: number;
}

export interface CommonOpponent {
  /** As player 1 recorded it, who has met this opponent themselves */
  name: string;
  p1Wins: number;
  p1Losses: number;
  p1Draws: number;
  p1Total: number;
  p1WinRate: number;
  p2Wins: number;
  p2Losses: number;
  p2Draws: number;
  p2Total: number;
  p2WinRate: number;
  edge: "p1" | "p2" | "none";
}

export interface VersusResponse {
  record: HeadToHead | null;
  common: CommonOpponent[];
}

type Match = Pick<MatchRecord, "date" | "result" | "opponentName" | "opponentGemId">;

function count(matches: Match[]) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const m of matches) {
    if ((m.result as string) === "win") wins++;
    else if ((m.result as string) === "loss") losses++;
    else if ((m.result as string) === "draw") draws++;
  }
  const total = matches.length;
  return { wins, losses, draws, total, winRate: total > 0 ? (wins / total) * 100 : 0 };
}

function matchesAgainst(matches: Match[], player: VersusPlayer): Match[] {
  if (player.gemId) {
    const byId = matches.filter((m) => m.opponentGemId === player.gemId);
    if (byId.length > 0) return byId;
  }
  const names = new Set(
    [
      player.displayName,
      player.username,
      player.firstName && player.lastName ? `${player.firstName} ${player.lastName}` : undefined,
    ]
      .filter((n): n is string => !!n?.trim())
      .map(normalizeOpponentName)
  );
  return matches.filter((m) => {
    if (!m.opponentName?.trim() || !names.has(normalizeOpponentName(m.opponentName))) return false;
    // Same name but another GEM ID is another person
    return !(player.gemId && m.opponentGemId && m.opponentGemId !== player.gemId);
  });
}

/** The record between two players, from whichever of them logged more of their matches. */
export function headToHead(p1Matches: Match[], p2Matches: Match[], p1: VersusPlayer, p2: VersusPlayer): HeadToHead | null {
  const fromP1 = count(matchesAgainst(p1Matches, p2));
  const fromP2 = count(matchesAgainst(p2Matches, p1));
  const record =
    fromP1.total >= fromP2.total
      ? { p1Wins: fromP1.wins, p2Wins: fromP1.losses, draws: fromP1.draws }
      : { p1Wins: fromP2.losses, p2Wins: fromP2.wins, draws: fromP2.draws };
  const total = record.p1Wins + record.p2Wins + record.draws;
  return total > 0 ? { ...record, total } : null;
}

/** Everyone both players have met, most played first. */
export function commonOpponents(p1Matches: Match[], p2Matches: Match[]): CommonOpponent[] {
  const known = (g: OpponentGroup<Match>) => g.name !== "Unknown";
  const p1Groups = groupByOpponent(p1Matches).filter(known);
  const p2Groups = groupByOpponent(p2Matches).filter(known);

  const byKey = new Map(p2Groups.map((g) => [g.key, g]));
  const byName = new Map<string, OpponentGroup<Match>[]>();
  for (const g of p2Groups) {
    const norm = normalizeOpponentName(g.name);
    byName.set(norm, [...(byName.get(norm) ?? []), g]);
  }
  const isId = (g: OpponentGroup<Match>) => g.key.startsWith("gemid:");

  const common: CommonOpponent[] = [];
  for (const mine of p1Groups) {
    const theirs =
      byKey.get(mine.key) ??
      // By name only when one of the two records has no GEM ID to go by
      byName.get(normalizeOpponentName(mine.name))?.find((g) => !isId(mine) || !isId(g));
    if (!theirs) continue;
    const a = count(mine.matches);
    const b = count(theirs.matches);
    common.push({
      name: mine.name,
      p1Wins: a.wins,
      p1Losses: a.losses,
      p1Draws: a.draws,
      p1Total: a.total,
      p1WinRate: a.winRate,
      p2Wins: b.wins,
      p2Losses: b.losses,
      p2Draws: b.draws,
      p2Total: b.total,
      p2WinRate: b.winRate,
      edge: a.winRate > b.winRate ? "p1" : b.winRate > a.winRate ? "p2" : "none",
    });
  }
  return common.sort((x, y) => y.p1Total + y.p2Total - (x.p1Total + x.p2Total));
}
