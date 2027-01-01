/**
 * What the daily games keep in this browser: one entry for every game and day, "<slug>-<day>", thrown
 * away after a week. Each game has a format of its own, only `completed` and `won` are the same in all.
 */

export function savedGame(slug: string, day: string) {
  try {
    const raw = localStorage.getItem(`${slug}-${day}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Games save themselves with the first move, so an entry alone doesn't mean that the game is over. */
export function completedOn(slug: string, day: string): boolean {
  return savedGame(slug, day)?.completed === true;
}

/** Begun, but not finished. The crossword saves itself before the first letter, Matchup Mania did before the first pick. */
export function isUnderWay(slug: string, day: string): boolean {
  const game = savedGame(slug, day);
  if (!game || game.completed) return false;
  if (slug === "crossword") return !!game.cells?.flat().some((cell: { letter: string | null }) => cell.letter);
  if (slug === "matchupmania") return game.currentRound > 0;
  return true;
}

/** 75 is "1:15" */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// Every game's own word for how it went. None for the games that aren't on the games page.
const HOW: Record<string, (game: ReturnType<typeof savedGame>) => string> = {
  fabdoku: (game) => `${game.cells.flat().filter((cell: { correct: boolean }) => cell.correct).length}/9`,
  "fabdoku-card": (game) => HOW.fabdoku(game),
  crossword: (game) => clock(game.elapsedSeconds),
  connections: (game) => {
    if (!game.won) return `${game.solvedGroups.length} of 4 groups`;
    return game.mistakes === 0 ? "No mistakes" : `${game.mistakes} mistake${game.mistakes === 1 ? "" : "s"}`;
  },
  heroguesser: (game) => `${game.won ? game.guesses.length : "X"}/${game.maxGuesses}`,
  matchupmania: (game) => `${game.score}/10`,
  timeline: (game) => (game.won ? `${game.lives} ${game.lives === 1 ? "life" : "lives"} left` : "Out of lives"),
  trivia: (game) => `${game.score}/5`,
  shadowstrike: (game) => `${game.flips} flips, ${clock(game.elapsedMs / 1000)}`,
};

/** How a finished game went, in a word or two. Null if it isn't finished. */
export function resultOf(slug: string, day: string): { won: boolean; text: string } | null {
  const game = savedGame(slug, day);
  if (game?.completed !== true) return null;
  try {
    return { won: !!game.won, text: HOW[slug]?.(game) ?? "" };
  } catch {
    return { won: !!game.won, text: "" }; // Saved by an older version of the game
  }
}
