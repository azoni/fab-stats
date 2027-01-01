/** What a guess is compared by, in the order of the columns */
export const TRAITS = ["class", "talent", "age", "life", "intellect", "formats", "debut"] as const;
export type Trait = (typeof TRAITS)[number];

export interface Clue {
  result: "correct" | "close" | "wrong";
  /** What the guessed hero has */
  text: string;
  /** Where the answer is from there, with numbers */
  arrow?: "up" | "down";
}

/** What's saved of a guess. Its clues follow from the two names. */
export interface HeroGuess {
  heroName: string;
  /** Nobody reads them any more, but the version before January 2027 would, if it had to come back */
  clues?: Record<string, Clue["result"]>;
}

export interface GuessWithClues {
  heroName: string;
  clues: Record<Trait, Clue>;
}

export interface HeroGuesserGameState {
  date: string;
  guesses: HeroGuess[];
  maxGuesses: number;
  completed: boolean;
  won: boolean;
}

export interface HeroGuesserResult {
  date: string;
  won: boolean;
  guessCount: number;
  timestamp: number;
  uid: string;
}

export interface HeroGuesserStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  lastPlayedDate: string;
  hasShared?: boolean;
  guessDistribution: Record<number, number>;
}
