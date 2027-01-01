/**
 * One duplicate check for every way matches come in: extension, bookmarklet, paste,
 * CSV, single event, a guest's matches, the admin's sandbox and the automatic sync.
 *
 * Importing again never changes what is stored. It adds the matches that are new,
 * and gives stored ones what they were missing (a hero GEM knows, a store, the day of
 * an event that was still running, …).
 *
 * Firebase-free on purpose: the server functions use it too.
 */
import type { MatchRecord } from "@/types";
import { eventNameKey } from "./event-name";
import { hasRating, isCutRound, roundKey, splitNotes, withRound } from "./match-notes";
import { sanitizeVenueForWrite } from "./venue-normalize";

type MatchDraft = Omit<MatchRecord, "id" | "createdAt">;

/** What the check looks at. Matches stored long ago lack some of it. */
export interface MatchIdentity {
  date: string;
  result: string;
  notes?: string;
  opponentName?: string;
  opponentGemId?: string;
  /** GEM's number of the event (extension, bookmarklet and automatic sync) */
  gemEventId?: string;
  source?: string;
  /** Set when the player edits a stored match */
  editedAt?: string;
}

// ── Finding copies ──────────────────────────────────────────────

function identify(m: MatchIdentity) {
  const { event, round } = splitNotes(m.notes);
  const r = roundKey(round);
  return {
    event: `${m.date}|${eventNameKey(event)}`,
    round: r,
    roundKnown: r === "P" || /^\d+$/.test(r),
    // Players can rename themselves in GEM, their number stays
    opponent: [(m.opponentName ?? "").toLowerCase(), ...(m.opponentGemId ? [`#${m.opponentGemId}`] : [])],
  };
}

/** Within GEM's event: one opponent in one round is one match, whatever the result says now. */
function eventNumberKeys(m: MatchIdentity): string[] {
  if (!m.gemEventId) return [];
  const { round, roundKnown, opponent } = identify(m);
  return opponent.map((o) => `${m.gemEventId}|${round}|${o}${roundKnown ? "" : `|${m.result}`}`);
}

function fullKeys(m: MatchIdentity): string[] {
  const { event, round, opponent } = identify(m);
  return opponent.map((o) => `${event}|${round}|${o}|${m.result}`);
}

function opponentKeys(m: MatchIdentity): string[] {
  const { event, opponent } = identify(m);
  return opponent.map((o) => `${event}|${o}`);
}

/** The match in one text, for counting equal ones. */
export function matchFingerprint(m: MatchIdentity): string {
  return fullKeys(m)[0];
}

const isFromCsv = (m: MatchIdentity) => m.source === "csv" || hasRating(m.notes);

/** The same match although its round or result reads differently. */
function readsDifferently(stored: MatchIdentity, incoming: MatchIdentity): boolean {
  const a = identify(stored);
  const b = identify(incoming);
  if (!a.roundKnown || !b.roundKnown) return false;
  // The player corrected the result after importing it
  if (a.round === b.round) return !!stored.editedAt;
  // CSV files keep counting through the cut ("Round 6"), GEM's pages start over
  return (a.round === "P" || b.round === "P") && stored.result === incoming.result && (isFromCsv(stored) || isFromCsv(incoming));
}

/** For each incoming match that is stored already: the stored one. */
export function findCopies<S extends MatchIdentity, I extends MatchIdentity>(
  stored: readonly S[],
  incoming: readonly I[],
): Map<I, S> {
  const index = (keysOf: (m: MatchIdentity) => string[]) => {
    const byKey = new Map<string, S[]>();
    for (const s of stored) {
      for (const key of keysOf(s)) {
        const list = byKey.get(key);
        if (list) list.push(s);
        else byKey.set(key, [s]);
      }
    }
    return (m: MatchIdentity, fits: (s: S) => boolean) => {
      for (const key of keysOf(m)) {
        const hit = byKey.get(key)?.find(fits);
        if (hit) return hit;
      }
      return undefined;
    };
  };
  const findInEvent = index(eventNumberKeys);
  const findSame = index(fullKeys);
  const findOpponent = index(opponentKeys);

  const copies = new Map<I, S>();
  // Two events of one name on one day (On Demand, two Armories) differ only in their
  // number. A stored match without one belongs to the first event that claims it.
  const eventOf = new Map<S, string>();
  const couldBe = (s: S, m: I) => {
    const number = s.gemEventId || eventOf.get(s);
    return !number || !m.gemEventId || number === m.gemEventId;
  };
  const pair = (m: I, s: S) => {
    copies.set(m, s);
    if (m.gemEventId && !eventOf.has(s)) eventOf.set(s, m.gemEventId);
  };

  const open: I[] = [];
  for (const m of incoming) {
    const s = findInEvent(m, () => true) ?? findSame(m, (c) => couldBe(c, m));
    if (s) pair(m, s);
    else open.push(m);
  }
  // Second look: only in events the import has already recognised, and only at stored
  // matches it hasn't accounted for. Otherwise a second event of the same name against
  // the same people would pass for the first one.
  const recognised = new Set([...copies.keys()].map((m) => identify(m).event));
  const taken = new Set(copies.values());
  // Matches of the cut fit any round, so those with a round of their own choose first
  const isCut = (m: I) => identify(m).round === "P";
  for (const m of [...open.filter((o) => !isCut(o)), ...open.filter(isCut)]) {
    if (!recognised.has(identify(m).event)) continue;
    const s = findOpponent(m, (c) => !taken.has(c) && couldBe(c, m) && readsDifferently(c, m));
    if (!s) continue;
    pair(m, s);
    taken.add(s);
  }
  return copies;
}

// ── The opponent's record of the same match ─────────────────────

const OPPOSITE: Record<string, string> = { win: "loss", loss: "win", draw: "draw" };

/** The same round of the same event, however either player imported it. */
export function sharedRoundKey(m: Pick<MatchIdentity, "date" | "notes">): string {
  const { event, round } = splitNotes(m.notes);
  return `${m.date}|${eventNameKey(event)}|${roundKey(round)}`;
}

const cutNumber = (m: Pick<MatchIdentity, "notes">) => /^(?:Round )?P(\d+)$/i.exec(splitNotes(m.notes).round)?.[1];

/**
 * The opponent's side of a match, out of their matches with the same `sharedRoundKey`.
 * In the cut they can have several of those, one per round. When it isn't clear which
 * one it was, there is no answer: a hero would land on somebody else's match.
 */
export function otherSide<T extends Pick<MatchIdentity, "notes" | "result">>(
  mine: Pick<MatchIdentity, "notes" | "result">,
  theirs: readonly T[] | undefined,
): T | undefined {
  const opposite = (theirs ?? []).filter((m) => m.result === OPPOSITE[mine.result]);
  if (!isCutRound(splitNotes(mine.notes).round)) return opposite[0];
  const number = cutNumber(mine);
  const sameRound = number && opposite.find((m) => cutNumber(m) === number);
  if (sameRound) return sameRound;
  const possible = opposite.filter((m) => !number || !cutNumber(m));
  return possible.length === 1 ? possible[0] : undefined;
}

// ── Completing stored matches ───────────────────────────────────

const COMPLETABLE = [
  "heroPlayed",
  "opponentHero",
  "format",
  "eventType",
  "rated",
  "venue",
  "goingFirst",
  "matchNotes",
  "decklistUrl",
  "opponentGemId",
  "gemEventId",
] as const satisfies readonly (keyof MatchDraft)[];

/** Only for the next import, players don't see these. */
const INTERNAL = new Set<string>(["opponentGemId", "gemEventId", "dateGuessed"]);

const isMissing = (value: unknown) =>
  value === undefined || value === null || value === "" || value === "Unknown" || value === "Other";

/** Which round of the cut it was, not just that it was one. */
const isExactCutRound = (round: string) => isCutRound(round) && !/^playoff$/i.test(round);

/** Stored while the event was running, under the day of the import. Matches from before
 *  `dateGuessed` don't say so: there it's the day they were added. */
export const hasGuessedDate = (m: Partial<Pick<MatchRecord, "date" | "dateGuessed" | "gemEventId" | "createdAt">>) =>
  m.dateGuessed ?? (!!m.gemEventId && !!m.date && `${m.createdAt}`.startsWith(m.date));

/** What a copy knows that the stored match doesn't. */
export function missingDetails(stored: Partial<MatchRecord>, copy: Partial<MatchDraft>): Partial<MatchDraft> {
  const found: Record<string, unknown> = {};
  for (const field of COMPLETABLE) {
    if (!isMissing(stored[field])) continue;
    const value = field === "venue" ? sanitizeVenueForWrite(copy.venue) : copy[field];
    if (!isMissing(value)) found[field] = value;
  }
  if (copy.date && !copy.dateGuessed && hasGuessedDate(stored)) {
    if (copy.date !== stored.date) found.date = copy.date;
    if (stored.dateGuessed) found.dateGuessed = false;
  }
  const { round } = splitNotes(copy.notes);
  if (isExactCutRound(round) && !isExactCutRound(splitNotes(stored.notes).round)) {
    found.notes = withRound(stored.notes, round);
  }
  return found as Partial<MatchDraft>;
}

export interface Completion<S> {
  stored: S;
  details: Partial<MatchDraft>;
}

export interface ImportPlan<S, I> {
  /** Not stored yet */
  fresh: I[];
  /** Stored, and the import knows something about them that was missing */
  completions: Completion<S>[];
}

export function planImport<S extends MatchIdentity & Partial<MatchRecord>, I extends MatchIdentity & Partial<MatchDraft>>(
  stored: readonly S[],
  incoming: readonly I[],
): ImportPlan<S, I> {
  const copies = findCopies(stored, incoming);
  const details = new Map<S, Partial<MatchDraft>>();
  for (const [m, s] of copies) {
    const known = details.get(s);
    const more = missingDetails({ ...s, ...known }, m);
    if (Object.keys(more).length > 0) details.set(s, { ...known, ...more });
  }
  // An event that is still running stays on the day its first rounds were stored under
  const inEvent = new Map(stored.map((s) => [s.gemEventId, s]));
  const sameDay = (m: I): I => {
    const first = m.dateGuessed && m.gemEventId ? inEvent.get(m.gemEventId) : undefined;
    return first ? { ...m, date: first.date, dateGuessed: hasGuessedDate(first) } : m;
  };
  return {
    fresh: incoming.filter((m) => !copies.has(m)).map(sameDay),
    completions: [...details].map(([s, d]) => ({ stored: s, details: d })),
  };
}

/** Something the player will notice, not only numbers for the next import. */
export function isNoticeable(completion: Completion<unknown>): boolean {
  return Object.keys(completion.details).some((field) => !INTERNAL.has(field));
}

const heroesKnown = (m: Partial<MatchDraft>) => !isMissing(m.heroPlayed) && !isMissing(m.opponentHero);

/** Community matchups count a match once both heroes are known: is that new here? */
export function completesHeroes(completion: Completion<Partial<MatchDraft>>): boolean {
  return !heroesKnown(completion.stored) && heroesKnown({ ...completion.stored, ...completion.details });
}

/** The import for stores that keep all matches in one list (guests, the sandbox). */
export function importIntoList(
  stored: readonly MatchRecord[],
  incoming: readonly MatchDraft[],
): { matches: MatchRecord[]; imported: number; completed: number } {
  const { fresh, completions } = planImport(stored, incoming);
  const details = new Map(completions.map((c) => [c.stored, c.details]));
  const createdAt = new Date().toISOString();
  return {
    matches: [
      ...stored.map((m) => (details.has(m) ? { ...m, ...details.get(m) } : m)),
      ...fresh.map((m) => ({ ...m, id: crypto.randomUUID(), createdAt })),
    ],
    imported: fresh.length,
    completed: completions.filter(isNoticeable).length,
  };
}
