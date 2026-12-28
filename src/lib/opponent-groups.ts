import type { MatchRecord } from "@/types";

/**
 * Who counts as the same opponent across one player's matches. Used by the
 * opponent statistics and by the public view of a match history, which has to
 * group people the same way without naming them. Firebase-free on purpose.
 */

/** Normalize an opponent name: trim, handle "Last, First" → "First Last" */
export function normalizeOpponentName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "unknown";
  const commaMatch = trimmed.match(/^(.+?),\s+(.+)$/);
  if (commaMatch) {
    return `${commaMatch[2]} ${commaMatch[1]}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

type OpponentFields = Pick<MatchRecord, "date" | "result" | "opponentName" | "opponentGemId">;

export interface OpponentGroup<T> {
  /** `gemid:<GEM ID>` or `name:<normalized name>` */
  key: string;
  /** Most recent spelling of the name, or "Unknown" */
  name: string;
  matches: T[];
}

/** Byes aren't real opponents. */
export function isByeRecord(match: Pick<MatchRecord, "result" | "opponentName">): boolean {
  return (match.result as string) === "bye" || /^bye$/i.test(match.opponentName?.trim() || "");
}

/**
 * Group matches by opponent: by GEM ID where there is one, otherwise by name.
 * Name-only matches join the GEM ID that carries the same name.
 */
export function groupByOpponent<T extends OpponentFields>(all: T[]): OpponentGroup<T>[] {
  const matches = all.filter((m) => !isByeRecord(m));

  // Most recent name per GEM ID, and per normalized name for name-only matches
  const gemIdToName = new Map<string, { name: string; date: string }>();
  const normalizedToDisplay = new Map<string, { name: string; date: string }>();
  const nameToGemId = new Map<string, string>();
  for (const match of matches) {
    const name = match.opponentName?.trim() || "Unknown";
    if (match.opponentGemId) {
      const existing = gemIdToName.get(match.opponentGemId);
      if (!existing || match.date > existing.date) gemIdToName.set(match.opponentGemId, { name, date: match.date });
      if (match.opponentName) nameToGemId.set(normalizeOpponentName(match.opponentName), match.opponentGemId);
    } else {
      const norm = normalizeOpponentName(name);
      const existing = normalizedToDisplay.get(norm);
      if (!existing || match.date > existing.date) normalizedToDisplay.set(norm, { name, date: match.date });
    }
  }

  const groups = new Map<string, T[]>();
  for (const match of matches) {
    let gemId = match.opponentGemId;
    const norm = gemId ? "" : normalizeOpponentName(match.opponentName?.trim() || "Unknown");
    if (!gemId) gemId = nameToGemId.get(norm);
    const key = gemId ? `gemid:${gemId}` : `name:${norm}`;
    const existing = groups.get(key);
    if (existing) existing.push(match);
    else groups.set(key, [match]);
  }

  return Array.from(groups, ([key, grouped]) => ({
    key,
    name:
      (key.startsWith("gemid:")
        ? gemIdToName.get(key.slice(6))?.name
        : normalizedToDisplay.get(key.slice(5))?.name) || "Unknown",
    matches: grouped,
  }));
}

/** How many different people somebody played. Unnamed opponents can't be told apart, so they don't count. */
export function countOpponents(matches: OpponentFields[]): number {
  return groupByOpponent(matches).filter((g) => g.name.toLowerCase() !== "unknown").length;
}
