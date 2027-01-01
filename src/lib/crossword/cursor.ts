import { crosswordWordKey } from "./solved-words";
import type { CellState, CrosswordPuzzle, Direction, PlacedWord, SolvedWordId } from "./types";

/** The cell that gets the next letter, and the direction of the word that is being filled in. */
export interface Cursor {
  row: number;
  col: number;
  direction: Direction;
  /** Letters that are there already and that the cursor has just jumped over, see `typed()` */
  skipped?: string;
  /** Where the letter before this went. The cursor may be in another word by now, see `erased()` */
  last?: Cursor;
}

type Cells = CellState[][];
type Cell = [row: number, col: number];
export interface Move {
  cells: Cells;
  cursor: Cursor;
}

const across = (direction: Direction) => direction === "across";
const crossing = (direction: Direction): Direction => (across(direction) ? "down" : "across");

export const cellsOf = (word: PlacedWord): Cell[] =>
  Array.from(word.word, (_, i): Cell => (across(word.direction) ? [word.row, word.col + i] : [word.row + i, word.col]));

/** Some puzzles have a word inside another one, like HORN in THORNS. The longer one stands for both. */
export const wordAt = (puzzle: CrosswordPuzzle, { row, col, direction }: Cursor): PlacedWord | undefined =>
  puzzle.words
    .filter((w) => w.direction === direction && cellsOf(w).some(([r, c]) => r === row && c === col))
    .sort((a, b) => b.word.length - a.word.length)[0];

const isSolved = (word: PlacedWord, cells: Cells) =>
  cellsOf(word).every(([r, c], i) => cells[r][c].letter === word.word[i]);

export const solvedWords = (puzzle: CrosswordPuzzle, cells: Cells): SolvedWordId[] =>
  puzzle.words.filter((word) => isSolved(word, cells)).map(crosswordWordKey);

export const isFull = (puzzle: CrosswordPuzzle, cells: Cells) =>
  puzzle.words.every((word) => cellsOf(word).every(([r, c]) => cells[r][c].letter));

/** The letters of a solved word are right, so they stay. */
const isSettled = (puzzle: CrosswordPuzzle, cells: Cells, row: number, col: number) =>
  (["across", "down"] as const).some((direction) => {
    const word = wordAt(puzzle, { row, col, direction });
    return word && isSolved(word, cells);
  });

const withLetter = (cells: Cells, row: number, col: number, letter: string | null): Cells =>
  cells.map((line, r) => (r === row ? line.map((cell, c) => (c === col ? { letter, revealed: false } : cell)) : line));

const lettersIn = (all: Cell[], cells: Cells) => all.map(([r, c]) => cells[r][c].letter ?? "").join("");

/** On the word's first empty cell, or at its beginning. */
export function intoWord(word: PlacedWord, cells: Cells): Cursor {
  const all = cellsOf(word);
  const at = Math.max(
    all.findIndex(([r, c]) => !cells[r][c].letter),
    0,
  );
  return { row: all[at][0], col: all[at][1], direction: word.direction, skipped: lettersIn(all.slice(0, at), cells) };
}

/** As the clues are listed: first those across, then those down. */
const inOrder = (puzzle: CrosswordPuzzle) =>
  puzzle.words
    .filter((word) => wordAt(puzzle, word) === word)
    .sort((a, b) => a.direction.localeCompare(b.direction) || a.number - b.number);

/** The other words in the order of their clues, beginning with the one after this (or before it, going back). */
function others(puzzle: CrosswordPuzzle, word: PlacedWord | undefined, back = false): PlacedWord[] {
  const words = back ? inOrder(puzzle).reverse() : inOrder(puzzle);
  const at = words.findIndex((w) => w === word);
  return [...words.slice(at + 1), ...words.slice(0, Math.max(at, 0))];
}

/** Where a game begins or goes on: in the first word with an empty cell. */
export function start(puzzle: CrosswordPuzzle, cells: Cells): Cursor {
  const words = inOrder(puzzle);
  const open = words.find((w) => cellsOf(w).some(([r, c]) => !cells[r][c].letter));
  return intoWord(open ?? words[0], cells);
}

/** The next clue that isn't solved, or the one before. */
export function toNextClue(puzzle: CrosswordPuzzle, cells: Cells, cursor: Cursor, back = false): Cursor {
  const next = others(puzzle, wordAt(puzzle, cursor), back).find((w) => !isSolved(w, cells));
  return next ? intoWord(next, cells) : cursor;
}

/** A tap on a cell. A second one turns to the word that crosses it there. */
export function tapped(puzzle: CrosswordPuzzle, cursor: Cursor | null, row: number, col: number): Cursor {
  const again = cursor?.row === row && cursor.col === col;
  const direction = cursor?.direction ?? "across";
  const at = { row, col, direction: again ? crossing(direction) : direction };
  return wordAt(puzzle, at) ? at : { row, col, direction: crossing(at.direction) };
}

/** An arrow key: to the next cell that way, also across a gap. */
export function moved(puzzle: CrosswordPuzzle, cursor: Cursor, down: number, right: number): Cursor {
  for (let row = cursor.row + down, col = cursor.col + right; ; row += down, col += right) {
    const cell = puzzle.solution[row]?.[col];
    if (cell === undefined) return cursor;
    if (cell === null) continue;
    const at: Cursor = { row, col, direction: down ? "down" : "across" };
    return wordAt(puzzle, at) ? at : { row, col, direction: crossing(at.direction) };
  }
}

/**
 * A letter for the cell under the cursor. Then it goes on to the word's next empty cell, and out of
 * a full word to the next one that isn't.
 */
export function typed(puzzle: CrosswordPuzzle, cells: Cells, cursor: Cursor, letter: string): Move {
  const { row, col, direction, skipped = "" } = cursor;
  // Some type a word from beginning to end, also the letters that are there already
  const repeated = skipped[0] === letter;
  if (repeated && puzzle.solution[row][col] !== letter) {
    return { cells, cursor: { ...cursor, skipped: skipped.slice(1) } };
  }

  const word = wordAt(puzzle, cursor)!;
  const all = cellsOf(word);
  const at = all.findIndex(([r, c]) => r === row && c === col);
  const wasEmpty = !cells[row][col].letter;
  const now = isSettled(puzzle, cells, row, col) ? cells : withLetter(cells, row, col, letter);
  const last = now === cells ? undefined : { row, col, direction };
  if (!wasEmpty) {
    const [r, c] = all[at + 1] ?? all[at];
    return { cells: now, cursor: { row: r, col: c, direction, last } };
  }

  const isEmpty = ([r, c]: Cell) => !now[r][c].letter;
  const next = all.findIndex((cell, i) => i > at && isEmpty(cell));
  // Was this the repeated letter, its own one is still to come
  const passed =
    (repeated ? skipped.slice(1) + letter : "") + lettersIn(all.slice(at + 1, next < 0 ? undefined : next), now);
  const to = all[next] ?? all.find(isEmpty);
  if (to) return { cells: now, cursor: { row: to[0], col: to[1], direction, skipped: passed, last } };
  const open = others(puzzle, word).find((w) => cellsOf(w).some(isEmpty));
  if (!open) return { cells: now, cursor: { row, col, direction } };
  const there = intoWord(open, now);
  return { cells: now, cursor: { ...there, skipped: passed + there.skipped, last } };
}

/** Takes back the letter typed just before. Otherwise the one under the cursor, or the one before it if there is none. */
export function erased(puzzle: CrosswordPuzzle, cells: Cells, cursor: Cursor): Move {
  const { row, col, direction, last } = cursor;
  const canGo = (r: number, c: number) => cells[r][c].letter && !isSettled(puzzle, cells, r, c);
  if (last && canGo(last.row, last.col)) return { cells: withLetter(cells, last.row, last.col, null), cursor: last };
  if (canGo(row, col)) return { cells: withLetter(cells, row, col, null), cursor: { row, col, direction } };
  const all = cellsOf(wordAt(puzzle, cursor)!);
  const [r, c] = all[all.findIndex(([r, c]) => r === row && c === col) - 1] ?? [row, col];
  return { cells: canGo(r, c) ? withLetter(cells, r, c, null) : cells, cursor: { row: r, col: c, direction } };
}
