import { getDateOffset } from "./date";
import { mulberry32, seededShuffle } from "./seeded-random";

/**
 * The first UTC day on which the games deal their puzzles. Before it every day drew from the whole
 * bank, whatever had just been there: the same Connections puzzle came up two days in a row.
 */
export const DEALT_FROM = "2027-01-05";

type Key = string | number;

interface Era {
  from: string;
  keys: readonly Key[];
}

interface Deck {
  /**
   * What is dealt from which day on, oldest first. More puzzles need an era of their own, which begins
   * in the future: added to an existing one they change what people have played already.
   */
  eras: readonly Era[];
  perDay?: number;
  /** What came up on a day before the first era. Left out, the first round doesn't know about it. */
  before?: (dateStr: string) => readonly Key[];
  /** Any number that no other deck has, or both go through their cards in the same order. */
  seed: number;
}

/** What came up in the days before an era goes to the end of its first round. */
const RECENT_DAYS = 28;

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/**
 * Deals puzzles like a deck of cards: nothing comes back before the others have had their turn. Each
 * round has another order, but a card stays in the same quarter of it. So there's always at least
 * three quarters of a round between two times.
 */
export function dealer({ eras, perDay = 1, before = () => [], seed }: Deck): (dateStr: string) => Key[] {
  const rounds = eras.map((): Key[][] => []);

  function order(at: number, round: number): Key[] {
    const known = rounds[at][round];
    if (known) return known;
    const { from, keys } = eras[at];
    const rng = mulberry32(Math.imul(seed * 10_000 + at * 1_000 + round, 2654435761));
    if (round > 0) {
      const last = order(at, round - 1);
      const quarter = (n: number) => Math.round((last.length * n) / 4);
      return (rounds[at][round] = [0, 1, 2, 3].flatMap((n) =>
        seededShuffle(last.slice(quarter(n), quarter(n + 1)), rng),
      ));
    }
    const recent = new Set<Key>();
    for (let i = RECENT_DAYS; i > 0; i--) {
      for (const key of deal(getDateOffset(from, -i))) {
        recent.delete(key); // To the end, where the latest are
        recent.add(key);
      }
    }
    const rested = keys.filter((key) => !recent.has(key));
    return (rounds[at][0] = [...seededShuffle(rested, rng), ...[...recent].filter((key) => keys.includes(key))]);
  }

  function deal(dateStr: string): Key[] {
    const at = eras.filter(({ from }) => from <= dateStr).length - 1;
    if (at < 0) return [...before(dateStr)];
    const { from, keys } = eras[at];
    const first = daysBetween(from, dateStr) * perDay;
    return Array.from({ length: perDay }, (_, i) => {
      const card = first + i;
      return order(at, Math.floor(card / keys.length))[card % keys.length];
    });
  }

  return deal;
}
