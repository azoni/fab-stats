import assert from "node:assert/strict";
import test from "node:test";
import {
  cellsOf,
  erased,
  isFull,
  moved,
  solvedWords,
  start,
  tapped,
  toNextClue,
  typed,
  wordAt,
  type Cursor,
  type Move,
} from "../src/lib/crossword/cursor";
import { createFreshGameState } from "../src/lib/crossword/game-state";
import { generateDailyPuzzle } from "../src/lib/crossword/puzzle-generator";
import type { CrosswordPuzzle, PlacedWord } from "../src/lib/crossword/types";

/** BALL and LEAF across, BOLD and LIFE down. */
const GRID = ["BALL.", "O..I.", "LEAF.", "D..E."];
const solution = GRID.map((line) => [...line].map((c) => (c === "." ? null : c)));
const word = (number: number, text: string, row: number, col: number, direction: "across" | "down"): PlacedWord => ({
  number,
  word: text,
  clue: text,
  row,
  col,
  direction,
});
const puzzle: CrosswordPuzzle = {
  date: "2027-01-01",
  width: 5,
  height: 4,
  words: [
    word(1, "BALL", 0, 0, "across"),
    word(1, "BOLD", 0, 0, "down"),
    word(2, "LIFE", 0, 3, "down"),
    word(3, "LEAF", 2, 0, "across"),
  ],
  solution,
  numbers: solution.map((line) => line.map(() => null)),
};
const empty = createFreshGameState(puzzle.date, puzzle).cells;

const type = (letters: string, from: Move): Move =>
  [...letters].reduce((at, letter) => typed(puzzle, at.cells, at.cursor, letter), from);
const begin = (cursor: Cursor, cells = empty): Move => ({ cells, cursor });
const clueAt = ({ cursor }: { cursor: Cursor }) => wordAt(puzzle, cursor)?.word;
const at = ({ cursor }: { cursor: Cursor }) => [cursor.row, cursor.col];
const shown = ({ cells }: { cells: Move["cells"] }) =>
  cells.map((line, r) => line.map((cell, c) => (solution[r][c] === null ? "." : (cell.letter ?? "_"))).join(""));

test("a puzzle can be typed in from beginning to end, without touching a cell", () => {
  const done = type("BALL" + "LEAF" + "BOLD" + "LIFE", begin(start(puzzle, empty)));
  assert.deepEqual(shown(done), GRID);
  assert.equal(solvedWords(puzzle, done.cells).length, 4);
});

test("somebody who types only the missing letters gets there, too", () => {
  const done = type("BALL" + "LEAF" + "OD" + "IE", begin(start(puzzle, empty)));
  assert.deepEqual(shown(done), GRID);
});

test("both ways of typing work for every puzzle of four months", () => {
  for (let i = 0; i < 120; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const real = generateDailyPuzzle(day);
    const fresh = createFreshGameState(day, real).cells;
    for (const missingOnly of [true, false]) {
      let now: Move = { cells: fresh, cursor: start(real, fresh) };
      let keys = 0;
      while (!isFull(real, now.cells)) {
        const here = wordAt(real, now.cursor)!;
        const open = cellsOf(here).map(([r, c]) => !now.cells[r][c].letter);
        for (const [n, letter] of [...here.word].entries()) {
          if (missingOnly && !open[n]) continue;
          now = typed(real, now.cells, now.cursor, letter);
          assert.ok(++keys < 200, `${day}: the cursor is stuck in ${here.word}`);
        }
        assert.equal(
          cellsOf(here)
            .map(([r, c]) => now.cells[r][c].letter ?? "_")
            .join(""),
          here.word,
          day,
        );
      }
      assert.equal(solvedWords(real, now.cells).length, real.words.length, day);
    }
  }
});

test("a word inside another one doesn't get in the way", () => {
  // 2026-12-02 has HORN in THORNS
  const day = generateDailyPuzzle("2026-12-02");
  const fresh = createFreshGameState(day.date, day).cells;
  const inside = day.words.find((w) => w.word === "HORN")!;
  assert.equal(wordAt(day, inside)?.word, "THORNS");
  const seen = new Set<string>();
  let cursor = start(day, fresh);
  for (let i = 0; i < day.words.length; i++) {
    seen.add(wordAt(day, cursor)!.word);
    cursor = toNextClue(day, fresh, cursor);
  }
  assert.deepEqual(
    [...seen].sort(),
    day.words
      .map((w) => w.word)
      .filter((w) => w !== "HORN")
      .sort(),
  );
});

test("a full word leads to the next one that isn't", () => {
  const afterFirst = type("BALL", begin(start(puzzle, empty)));
  assert.equal(clueAt(afterFirst), "LEAF");
  assert.deepEqual(at(afterFirst), [2, 0]);
  // The first letters of both words down are there by now
  const afterBoth = type("LEAF", afterFirst);
  assert.equal(clueAt(afterBoth), "BOLD");
  assert.deepEqual(at(afterBoth), [1, 0]);
});

test("a wrong letter stays until it's overwritten, and then the cursor goes one on", () => {
  const wrong = type("BXLL", begin(start(puzzle, empty)));
  assert.equal(shown(wrong)[0], "BXLL.");
  const fixed = typed(puzzle, wrong.cells, tapped(puzzle, { row: 2, col: 0, direction: "across" }, 0, 1), "A");
  assert.equal(shown(fixed)[0], "BALL.");
  assert.deepEqual(at(fixed), [0, 2]);
});

test("the letters of a solved word can't be lost", () => {
  const solved = type("BALL", begin(start(puzzle, empty)));
  const on = { row: 0, col: 0, direction: "down" } as const;
  const overwritten = typed(puzzle, solved.cells, on, "X");
  assert.equal(shown(overwritten)[0], "BALL.");
  assert.deepEqual(at(overwritten), [1, 0]);
  assert.equal(shown(erased(puzzle, solved.cells, on))[0], "BALL.");
});

test("a letter that looks repeated is only left out once", () => {
  // The first cell of BOLD is filled, and the cursor stands on the second
  const { cells, cursor } = type("BALLLEAF", begin(start(puzzle, empty)));
  const once = typed(puzzle, cells, cursor, "B");
  assert.equal(shown(once)[1], "_.._.");
  assert.equal(shown(typed(puzzle, once.cells, once.cursor, "B"))[1], "B.._.");
});

test("backspace takes the letter here, then those before", () => {
  const two = type("BA", begin(start(puzzle, empty)));
  const one = erased(puzzle, two.cells, two.cursor);
  assert.equal(shown(one)[0], "B___.");
  assert.deepEqual(at(one), [0, 1]);
  const none = erased(puzzle, one.cells, one.cursor);
  assert.equal(shown(none)[0], "____.");
  assert.deepEqual(at(erased(puzzle, none.cells, none.cursor)), [0, 0]);
});

test("backspace right after a letter takes back that one, wherever the cursor is by now", () => {
  // The letter has filled the word, and the cursor is in the next one
  const slip = type("BALX", begin(start(puzzle, empty)));
  assert.equal(clueAt(slip), "LEAF");
  const back = erased(puzzle, slip.cells, slip.cursor);
  assert.equal(shown(back)[0], "BAL_.");
  assert.deepEqual(at(back), [0, 3]);
  assert.equal(shown(erased(puzzle, back.cells, back.cursor))[0], "BA__.");

  // The cursor has jumped back to a gap
  const gap = type(
    "X",
    begin({ row: 0, col: 3, direction: "across" }, type("A", begin({ row: 0, col: 1, direction: "across" })).cells),
  );
  assert.deepEqual(at(gap), [0, 0]);
  assert.equal(shown(erased(puzzle, gap.cells, gap.cursor))[0], "_A__.");

  // It was typed over another one, in a full word
  const over = type("Z", begin({ row: 0, col: 1, direction: "across" }, slip.cells));
  assert.equal(shown(erased(puzzle, over.cells, over.cursor))[0], "B_LX.");
});

test("backspace after a word that is right leaves it alone", () => {
  const { cells, cursor } = type("BALL", begin(start(puzzle, empty)));
  const same = erased(puzzle, cells, cursor);
  assert.equal(shown(same)[0], "BALL.");
  assert.equal(clueAt(same), "LEAF");
});

test("a slip in a word's last letter can be taken back, in every word of four months", () => {
  for (let i = 0; i < 120; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const real = generateDailyPuzzle(day);
    const fresh = createFreshGameState(day, real).cells;
    for (const here of real.words.filter((w) => wordAt(real, w) === w)) {
      const from: Cursor = { row: here.row, col: here.col, direction: here.direction };
      const wrong = here.word.slice(0, -1) + (here.word.endsWith("X") ? "Q" : "X");
      const full = [...wrong].reduce((now, letter) => typed(real, now.cells, now.cursor, letter), begin(from, fresh));
      const back = erased(real, full.cells, full.cursor);
      const [row, col] = cellsOf(here).at(-1)!;
      assert.deepEqual([at(back), back.cells[row][col].letter], [[row, col], null], `${day} ${here.word}`);
    }
  }
});

test("a second tap turns to the crossing word, where there is one", () => {
  const first = tapped(puzzle, null, 0, 0);
  assert.equal(first.direction, "across");
  assert.equal(tapped(puzzle, first, 0, 0).direction, "down");
  const lonely = tapped(puzzle, first, 0, 1);
  assert.equal(tapped(puzzle, lonely, 0, 1).direction, "across");
  assert.equal(tapped(puzzle, first, 1, 3).direction, "down");
});

test("arrow keys go over gaps, stop at the edge, and there's always a word", () => {
  const from: Cursor = { row: 1, col: 0, direction: "down" };
  assert.deepEqual(moved(puzzle, from, 0, 1), { row: 1, col: 3, direction: "down" });
  assert.deepEqual(moved(puzzle, from, 0, -1), from);
  assert.deepEqual(moved(puzzle, { row: 0, col: 1, direction: "across" }, 1, 0), {
    row: 2,
    col: 1,
    direction: "across",
  });
});

test("the next clue is one that isn't solved, in both directions", () => {
  const { cells } = type("BALL", begin(start(puzzle, empty)));
  const inLeaf: Cursor = { row: 2, col: 0, direction: "across" };
  assert.equal(clueAt({ cursor: toNextClue(puzzle, cells, inLeaf) }), "BOLD");
  assert.equal(clueAt({ cursor: toNextClue(puzzle, cells, inLeaf, true) }), "LIFE");
});
