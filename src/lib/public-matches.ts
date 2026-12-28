import type { MatchRecord } from "@/types";
import { splitNotes } from "./match-notes";
import { groupByOpponent, normalizeOpponentName } from "./opponent-groups";

/**
 * What other players may see of a match history. Shared by the function that
 * serves it (netlify/functions/player-matches.mts) and the reader on the site
 * (src/lib/player-matches.ts). Firebase-free on purpose.
 *
 * Opponents appear as "Opponent 1", "Opponent 2", … unless they switched on
 * "Show Name on Opponent Profiles". The numbers are only there so that the
 * statistics can tell opponents apart; pages show "Opponent".
 */

/** Everything the public pages read. Private notes, GEM IDs and import details stay out. */
export const PUBLIC_MATCH_FIELDS = [
  "id",
  "date",
  "heroPlayed",
  "opponentHero",
  "opponentName",
  "result",
  "format",
  "notes",
  "venue",
  "eventType",
  "eventTypeOverride",
  "rated",
  "source",
  "editedAt",
  "day2",
  "decklistUrl",
  "createdAt",
] as const satisfies readonly (keyof MatchRecord)[];

export type PublicMatchRow = unknown[];

/** One player as the function sends them: rows aligned with `fields`. */
export interface PlayerMatchesResponse {
  fields: string[];
  players: Record<string, PublicMatchRow[]>;
  /** Names in the rows that belong to players who show their name */
  named: string[];
  /** Players whose matches this viewer may not see */
  closed: string[];
  /** Players left out to keep the answer small; ask for them again */
  later: string[];
}

export interface PlayerMatchesRequest {
  uid: string;
  /** First and last event date to include (YYYY-MM-DD) */
  from?: string;
  to?: string;
}

/** Most players one request may ask for. */
export const MAX_PLAYERS_PER_REQUEST = 20;

/** Somebody who switched on "Show Name on Opponent Profiles". */
export interface NamedPlayer {
  name: string;
  gemId?: string;
}

export class NamedPlayers {
  private byGemId = new Map<string, NamedPlayer>();
  private byName = new Map<string, NamedPlayer>();

  constructor(players: NamedPlayer[] = []) {
    for (const p of players) {
      if (!p.name?.trim()) continue;
      if (p.gemId) this.byGemId.set(p.gemId, p);
      this.byName.set(normalizeOpponentName(p.name), p);
    }
  }

  /** The name to show for an opponent, if it is theirs and they show it. */
  find(groupKey: string, recordedName: string): string | undefined {
    if (groupKey.startsWith("gemid:")) {
      const byId = this.byGemId.get(groupKey.slice(6));
      if (byId) return byId.name;
      // Same name but another GEM ID is another person
      const byName = this.byName.get(normalizeOpponentName(recordedName));
      return byName && !byName.gemId ? byName.name : undefined;
    }
    return this.byName.get(normalizeOpponentName(recordedName))?.name;
  }
}

/** The event and the round, without the rating change some imports append. */
function publicNotes(notes: string | undefined): string | undefined {
  if (!notes) return undefined;
  const { event, round } = splitNotes(notes);
  return round ? `${event} | ${round}` : event;
}

/** The public view of one player's matches, in the same order. */
export function toPublicMatches(
  matches: MatchRecord[],
  namedPlayers: NamedPlayers = new NamedPlayers()
): { matches: MatchRecord[]; named: string[] } {
  const label = new Map<MatchRecord, string>();
  const named = new Set<string>();

  // Number opponents in the order they were first met
  const groups = groupByOpponent(matches)
    .map((g) => ({ ...g, first: g.matches.reduce((min, m) => (m.date < min ? m.date : min), g.matches[0].date) }))
    .sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));

  let n = 0;
  for (const group of groups) {
    const shown = namedPlayers.find(group.key, group.name);
    let name: string;
    if (shown && !named.has(shown)) {
      name = shown;
      named.add(shown);
    } else if (group.name === "Unknown") {
      name = "Unknown";
    } else {
      name = `Opponent ${++n}`;
    }
    for (const m of group.matches) label.set(m, name);
  }

  const out = matches.map((m) => {
    const open: Record<string, unknown> = {};
    for (const field of PUBLIC_MATCH_FIELDS) {
      const value = field === "notes" ? publicNotes(m.notes) : m[field];
      if (value !== undefined && value !== null) open[field] = value;
    }
    const name = label.get(m);
    if (name) open.opponentName = name;
    else open.opponentName = "BYE"; // byes are the only matches without a group
    return open as unknown as MatchRecord;
  });
  return { matches: out, named: [...named] };
}

export function toPublicRows(matches: MatchRecord[]): PublicMatchRow[] {
  return matches.map((m) => PUBLIC_MATCH_FIELDS.map((field) => m[field] ?? null));
}

export function fromPublicRows(fields: readonly string[], rows: PublicMatchRow[]): MatchRecord[] {
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (let i = 0; i < fields.length; i++) {
      if (row[i] !== null && row[i] !== undefined) out[fields[i]] = row[i];
    }
    return out as unknown as MatchRecord;
  });
}
