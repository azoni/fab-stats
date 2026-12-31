import type { MatchRecord } from "@/types";
import { auth } from "./firebase";
import {
  MAX_PLAYERS_PER_REQUEST,
  fromPublicRows,
  type PlayerMatchesRequest,
  type PlayerMatchesResponse,
} from "./public-matches";
import type { VersusResponse } from "./versus";

/**
 * Other players' matches, as far as they are public. The records themselves can
 * only be read by their owner (getMatchesByUserId); the public part comes from
 * netlify/functions/player-matches.mts.
 */
const ENDPOINT = "/api/player-matches";

declare global {
  interface Window {
    /** A guest's question for the player whose page this is. It went out with the page (og-rewrite.ts). */
    earlyMatches?: { body: string; answer: Promise<Response> };
  }
}

async function post<T>(question: unknown): Promise<T> {
  const body = JSON.stringify(question);
  const token = await auth.currentUser?.getIdToken();
  const send = () =>
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body,
    });
  const early = !token && window.earlyMatches?.body === body ? window.earlyMatches.answer : undefined;
  delete window.earlyMatches; // an answer can be read once
  // One more try after a dropped connection or a server hiccup
  let res = await (early ?? send()).catch(() => null);
  if (!res || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 600));
    res = await send();
  }
  if (!res.ok) throw new Error(`Couldn't load matches (${res.status}).`);
  return res.json() as Promise<T>;
}

/** Questions on their way. A league page asks the same one twice at once, for its
 *  standings and for its statistics; both get the one answer. */
const underway = new Map<string, Promise<unknown>>();

function ask<T>(body: unknown): Promise<T> {
  const key = `${auth.currentUser?.uid ?? ""} ${JSON.stringify(body)}`;
  const running = underway.get(key);
  if (running) return running as Promise<T>;
  const answer = post<T>(body).finally(() => underway.delete(key));
  underway.set(key, answer);
  return answer;
}

export interface PlayerMatches {
  /** By player. Players this viewer may not see are missing. */
  matches: Map<string, MatchRecord[]>;
  /** Opponents in there who show their name; everyone else is "Opponent <number>" */
  named: Set<string>;
}

export async function getPlayerMatches(requests: PlayerMatchesRequest[]): Promise<PlayerMatches> {
  const matches = new Map<string, MatchRecord[]>();
  const named = new Set<string>();

  const chunks: PlayerMatchesRequest[][] = [];
  for (let i = 0; i < requests.length; i += MAX_PLAYERS_PER_REQUEST) {
    chunks.push(requests.slice(i, i + MAX_PLAYERS_PER_REQUEST));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      let rest = chunk;
      while (rest.length > 0) {
        const res = await ask<PlayerMatchesResponse>({ players: rest });
        for (const [uid, rows] of Object.entries(res.players)) matches.set(uid, fromPublicRows(res.fields, rows));
        res.named.forEach((name) => named.add(name));
        // Big histories come in more than one answer
        const later = new Set(res.later);
        const next = rest.filter((p) => later.has(p.uid));
        if (next.length >= rest.length) throw new Error("Couldn't load matches (no progress).");
        rest = next;
      }
    })
  );
  return { matches, named };
}

/** One player's public matches; empty if this viewer may not see them. */
export async function getMatchesOfPlayer(request: PlayerMatchesRequest): Promise<MatchRecord[]> {
  return (await getPlayerMatches([request])).matches.get(request.uid) ?? [];
}

/** The signed-in player compared with another: their record and the opponents both have met. */
export function getVersus(uid: string): Promise<VersusResponse> {
  return ask<VersusResponse>({ versus: uid });
}
