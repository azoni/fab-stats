import { dealer, DEALT_FROM } from "@/lib/games/deal";
import { dateToSeed, mulberry32, seededPick, seededShuffle } from "@/lib/games/seeded-random";
import { TRIVIA_QUESTIONS, type TriviaQuestion } from "./question-bank";

export const QUESTIONS_PER_GAME = 5;
export const WIN_THRESHOLD = 4;

/** New questions go to the end of the bank, and into an era of their own (see `dealer()`). */
const FIRST_QUESTIONS = TRIVIA_QUESTIONS.slice(0, 205);

/** One question of each category, a deck for each of them. */
const decks = [...new Set(FIRST_QUESTIONS.map((q) => q.category))].map((category, i) => {
  const ids = (questions: TriviaQuestion[]) => questions.filter((q) => q.category === category).map((q) => q.id);
  return dealer({
    eras: [{ from: DEALT_FROM, keys: ids(FIRST_QUESTIONS) }],
    before: (dateStr) => ids(drawQuestions(dateStr)),
    seed: 10 + i,
  });
});

export function generateDailyQuestions(dateStr: string): TriviaQuestion[] {
  if (dateStr < DEALT_FROM) return drawQuestions(dateStr);
  const today = new Set(decks.flatMap((deal) => deal(dateStr)));
  return seededShuffle(
    TRIVIA_QUESTIONS.filter(({ id }) => today.has(id)),
    mulberry32(dateToSeed(dateStr)),
  );
}

/** How the questions were chosen up to then: one of each category, whatever had just been there. */
function drawQuestions(dateStr: string): TriviaQuestion[] {
  const seed = dateToSeed(dateStr);
  const rng = mulberry32(seed);

  // Group by category
  const byCategory = new Map<string, TriviaQuestion[]>();
  for (const q of FIRST_QUESTIONS) {
    const arr = byCategory.get(q.category) || [];
    arr.push(q);
    byCategory.set(q.category, arr);
  }

  const categories = [...byCategory.keys()];
  const picked: TriviaQuestion[] = [];
  const usedIds = new Set<number>();

  // Pick one from each category first (up to 5)
  for (const cat of categories) {
    if (picked.length >= QUESTIONS_PER_GAME) break;
    const pool = (byCategory.get(cat) || []).filter((q) => !usedIds.has(q.id));
    if (pool.length > 0) {
      const [q] = seededPick(pool, 1, rng);
      picked.push(q);
      usedIds.add(q.id);
    }
  }

  // Fill remaining from any category
  if (picked.length < QUESTIONS_PER_GAME) {
    const remaining = FIRST_QUESTIONS.filter((q) => !usedIds.has(q.id));
    const extra = seededPick(remaining, QUESTIONS_PER_GAME - picked.length, rng);
    picked.push(...extra);
  }

  // Shuffle the final order
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }

  return picked.slice(0, QUESTIONS_PER_GAME);
}
