"use client";

import { useEffect, useMemo, type RefObject } from "react";
import { cellsOf, wordAt, type Cursor } from "@/lib/crossword/cursor";
import { isCrosswordWordSolved } from "@/lib/crossword/solved-words";
import type { CrosswordPuzzle, CrosswordGameState, PlacedWord } from "@/lib/crossword/types";

interface CrosswordGridProps {
  puzzle: CrosswordPuzzle;
  gameState: CrosswordGameState;
  cursor: Cursor | null;
  onCellClick: (row: number, col: number) => void;
  box: RefObject<HTMLDivElement | null>;
  /** How high the grid may get, where keys on the screen need their room. */
  maxHeight?: string;
  checkedCells?: Set<string>;
  /** Cells of words solved by the latest keystroke — gold pulse. */
  justSolvedCells?: Set<string>;
  /** Cells just filled by Reveal Word, keyed to their letter index — flip cascade. */
  revealCells?: Map<string, number> | null;
  /** Bumped per Check press so repeat checks shake the wrong letters again. */
  checkSeq?: number;
  /** Puzzle just completed this session — a diagonal gold wave sweeps the grid. */
  celebrateWave?: boolean;
  /** "r,c" of the cell the player just typed into — only its letter springs in
   *  (letters remount on reload and on checkedCells clears; those must stay still). */
  lastTypedKey?: string | null;
}

const keysOf = (word: PlacedWord) => cellsOf(word).map(([r, c]) => `${r},${c}`);

export function CrosswordGrid({
  puzzle,
  gameState,
  cursor,
  onCellClick,
  box,
  maxHeight,
  checkedCells,
  justSolvedCells,
  revealCells,
  checkSeq = 0,
  celebrateWave = false,
  lastTypedKey = null,
}: CrosswordGridProps) {
  const { width, height, words } = puzzle;

  // Tab and the arrow keys work while a cell has the focus, so it goes along with the cursor
  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) return;
    box.current.querySelector<HTMLElement>("[tabindex='0']")?.focus({ preventScroll: true });
  }, [cursor, box]);

  /** What a screen reader says for a cell, like "4 down and 6 across" */
  const names = useMemo(() => {
    const at = new Map<string, string>();
    for (const word of words) {
      for (const key of keysOf(word)) {
        const other = at.get(key);
        at.set(key, `${other ? `${other} and ` : ""}${word.number} ${word.direction}`);
      }
    }
    return at;
  }, [words]);

  const solvedCells = useMemo(
    () => new Set(words.filter((word) => isCrosswordWordSolved(gameState.solvedWords, word)).flatMap(keysOf)),
    [words, gameState.solvedWords],
  );
  const activeWord = cursor && wordAt(puzzle, cursor);
  const activeWordCells = new Set(activeWord ? keysOf(activeWord) : []);

  return (
    <div
      ref={box}
      // Or some screen readers take the letters for shortcuts of their own
      role="application"
      aria-label="Crossword. Type letters, and move with the arrow keys."
      className="mx-auto grid gap-0.5"
      style={{
        gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
        maxWidth: maxHeight
          ? `min(${width * 48}px, max(${width * 36}px, (${maxHeight}) * ${width / height}))`
          : width * 48,
      }}
    >
      {Array.from({ length: height }, (_, r) =>
        Array.from({ length: width }, (_, c) => {
          const key = `${r},${c}`;
          if (puzzle.solution[r][c] === null) return <div key={key} className="aspect-square" />;

          const { letter = null, revealed = false } = gameState.cells[r]?.[c] ?? {};
          const number = puzzle.numbers[r][c];
          const isActive = cursor?.row === r && cursor.col === c;
          const isSolved = solvedCells.has(key);
          const isCheckedWrong = checkedCells?.has(key);
          const [fill, edge] = isCheckedWrong
            ? ["bg-fab-loss/25", "ring-fab-loss/60"]
            : isActive || activeWordCells.has(key)
              ? [isActive ? "bg-fab-gold/40" : "bg-fab-gold/20", "ring-fab-gold/40"]
              : isSolved
                ? ["bg-fab-win/10", "ring-fab-win/25"]
                : ["bg-fab-text/10", "ring-fab-text/20"];

          const revealIdx = revealCells?.get(key);
          // The wave sweeps diagonally from the top-left on completion.
          const waveDelay = celebrateWave ? (r + c) * 35 : undefined;

          return (
            <button
              key={key}
              type="button"
              disabled={gameState.completed}
              tabIndex={isActive ? 0 : -1}
              aria-label={`${names.get(key)}: ${letter ?? "empty"}`}
              onClick={(e) => {
                // Safari gives a button no focus when it's clicked
                e.currentTarget.focus({ preventScroll: true });
                onCellClick(r, c);
              }}
              className={`relative flex aspect-square touch-manipulation select-none items-center justify-center rounded ring-inset ${fill} ${
                isActive ? "z-10 ring-2 ring-fab-gold" : `ring-1 ${edge}`
              } ${justSolvedCells?.has(key) ? "game-match-pop" : ""} ${waveDelay !== undefined ? "game-flip-in" : ""}`}
              // The cursor shows where the focus is
              style={{ outline: "none", animationDelay: waveDelay === undefined ? undefined : `${waveDelay}ms` }}
            >
              {/* Clue number */}
              {number !== null && (
                <span className="absolute left-1 top-[3px] text-[9px] font-semibold leading-none text-fab-muted sm:text-[10px]">
                  {number}
                </span>
              )}
              {/* Letter — only the JUST-typed letter springs in (reload/remounted
                  letters stay still); revealed words flip in one by one, and get
                  no fallback animation when the reveal window expires. */}
              {letter && (
                <span
                  // Another key for every press of Check: a wrong letter shakes each time. The
                  // button has to stay the same one, or it loses the focus and the arrow keys.
                  key={`${letter}:${isCheckedWrong ? checkSeq : 0}`}
                  className={`text-xl font-bold leading-none sm:text-2xl ${
                    revealed ? "text-fab-muted italic" : isSolved ? "text-fab-win" : "text-fab-text"
                  } ${
                    isCheckedWrong
                      ? "game-shake"
                      : revealIdx !== undefined
                        ? "game-flip-in"
                        : !revealed && key === lastTypedKey
                          ? "game-pop"
                          : ""
                  }`}
                  style={revealIdx !== undefined ? { animationDelay: `${revealIdx * 45}ms` } : undefined}
                >
                  {letter}
                </span>
              )}
            </button>
          );
        }),
      )}
    </div>
  );
}
