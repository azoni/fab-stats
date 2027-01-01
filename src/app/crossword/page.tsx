"use client";

import { notifyGameSaveFailure } from "@/lib/games/save-notify";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGameDay } from "@/components/games/GameDay";
import { GameNav } from "@/components/games/GameNav";
import { GameOver } from "@/components/games/GameOver";
import { CrosswordGrid } from "@/components/crossword/CrosswordGrid";
import { CrosswordClues } from "@/components/crossword/CrosswordClues";
import { CrosswordResult } from "@/components/crossword/CrosswordResult";
import { CrosswordShareCard } from "@/components/crossword/CrosswordShareCard";
import { CurrentClue } from "@/components/crossword/CurrentClue";
import { LetterKeys } from "@/components/crossword/LetterKeys";
import {
  erased,
  intoWord,
  isFull,
  moved,
  solvedWords,
  start,
  tapped,
  toNextClue,
  typed,
  wordAt,
  cellsOf,
  type Cursor,
} from "@/lib/crossword/cursor";
import { generateDailyPuzzle } from "@/lib/crossword/puzzle-generator";
import { dayName } from "@/lib/games/date";
import {
  createFreshGameState,
  loadGameState,
  saveGameState,
  cleanupOldStates,
} from "@/lib/crossword/game-state";
import { countCrosswordSolvedWords, isCrosswordWordSolved } from "@/lib/crossword/solved-words";
import { saveResult, loadStats, markShared } from "@/lib/crossword/firestore";
import { useGameFx } from "@/components/games/fx";
import { createCrosswordFeedEvent } from "@/lib/feed";
import { logActivity } from "@/lib/activity-log";
import { detectTierUp } from "@/lib/badge-tiers";
import { BadgeTierUpPopup } from "@/components/profile/BadgeTierUpPopup";
import { syncAchievementsAfterGame } from "@/lib/achievement-tracking";
import { useTouchScreen } from "@/hooks/useTouchScreen";
import type { CrosswordGameState, CrosswordStats, Direction } from "@/lib/crossword/types";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Down and right */
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export default function CrosswordPage() {
  const { user, profile, isAdmin } = useAuth();
  const { day: dateStr } = useGameDay();
  const puzzle = useMemo(() => generateDailyPuzzle(dateStr), [dateStr]);

  const [gameState, setGameState] = useState<CrosswordGameState | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  // Takes the place of the clue until the next key or tap
  const [note, setNote] = useState<string | null>(null);
  const isTouch = useTouchScreen();
  const gridBox = useRef<HTMLDivElement>(null);
  const keysBox = useRef<HTMLDivElement>(null);
  const [showResult, setShowResult] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [stats, setStats] = useState<CrosswordStats | null>(null);
  const [badgeTierUp, setBadgeTierUp] = useState<{ tier: import("@/lib/badge-tiers").BadgeTierInfo; count: number } | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [checkedCells, setCheckedCells] = useState<Set<string>>(new Set());
  // Celebrate only a completion earned this session (the load effect never sets it).
  const [celebrate, setCelebrate] = useState(false);
  const { play, haptic } = useGameFx();
  // Transient FX state: cells of words solved by the latest keystroke (gold pulse),
  // cells just filled by Reveal Word (flip cascade), and a counter that retriggers
  // the check-shake when Check is pressed again.
  const [justSolvedCells, setJustSolvedCells] = useState<Set<string>>(new Set());
  const [revealCells, setRevealCells] = useState<Map<string, number> | null>(null);
  const [checkSeq, setCheckSeq] = useState(0);
  // Only the just-typed cell's letter springs in (reload/remounted letters stay still).
  const [lastTypedKey, setLastTypedKey] = useState<string | null>(null);
  // Sequence tokens so overlapping solve/reveal FX windows don't truncate each other.
  const solvedFxSeq = useRef(0);
  const revealFxSeq = useRef(0);
  const completionSaved = useRef(false);
  const sharedDatesRef = useRef(new Set<string>());

  const triggerShared = useCallback(
    (gs: CrosswordGameState) => {
      if (sharedDatesRef.current.has(gs.date)) return;
      sharedDatesRef.current.add(gs.date);

      logActivity("crossword_share", gs.date);

      if (user?.uid) {
        markShared(user.uid).catch(() => {});
      }

      if (profile) {
        createCrosswordFeedEvent(
          profile,
          "shared",
          gs.date,
          gs.won,
          countCrosswordSolvedWords(gs.solvedWords, puzzle),
          puzzle.words.length,
          gs.elapsedSeconds,
          gs.checksUsed,
          gs.revealsUsed,
        ).catch(() => {});
      }
    },
    [user?.uid, profile, puzzle]
  );

  // Timer
  useEffect(() => {
    if (!gameState || gameState.completed || isPaused) return;
    const interval = setInterval(() => {
      setGameState((prev) => {
        if (!prev || prev.completed) return prev;
        const updated = { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
        saveGameState(updated);
        return updated;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [gameState?.completed, isPaused]);

  // Pause on tab hidden
  useEffect(() => {
    const handler = () => setIsPaused(document.hidden);
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, []);

  // Load state
  useEffect(() => {
    const saved = loadGameState(dateStr, puzzle);
    const state = saved ?? createFreshGameState(dateStr, puzzle);
    setGameState(state);
    if (state.completed) setShowResult(true);
    else setCursor(start(puzzle, state.cells));
    cleanupOldStates();
  }, [dateStr, puzzle]);

  // Load stats
  useEffect(() => {
    if (!user?.uid) return;
    loadStats(user.uid).then(setStats).catch(() => {});
  }, [user?.uid]);

  const word = useMemo(() => (cursor ? wordAt(puzzle, cursor) : undefined), [cursor, puzzle]);

  /** Keys at the bottom of the screen cover that part of the page: brings the puzzle to where it can be seen. */
  const showGrid = useCallback(
    (row = 0) => {
      if (!gridBox.current || !keysBox.current || getComputedStyle(keysBox.current).position !== "sticky") return;
      const grid = gridBox.current.getBoundingClientRect();
      const bottom = window.innerHeight - keysBox.current.offsetHeight - 8;
      const toTop = grid.top - 64; // the header's height
      const covered = grid.bottom - bottom;
      // On a very small screen there isn't room for all of it, then at least for this row
      const rowCovered = grid.top + (grid.height * (row + 1)) / puzzle.height - bottom;
      // Else its last row comes right above the keys. Any further up, and they would leave the bottom of the screen.
      const by = covered > toTop ? Math.max(toTop, rowCovered) : toTop < 0 || covered > 0 ? covered : 0;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
    },
    [puzzle],
  );

  const go = useCallback(
    (to: Cursor) => {
      setCursor(to);
      setNote(null);
      showGrid(to.row);
    },
    [showGrid],
  );

  const focusPuzzle = () =>
    gridBox.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus({ preventScroll: true });

  const handleCellClick = useCallback(
    (row: number, col: number) => {
      if (!gameState || gameState.completed) return;
      go(tapped(puzzle, cursor, row, col));
    },
    [gameState, cursor, puzzle, go]
  );

  const handleNextClue = useCallback(
    (back = false) => {
      if (!gameState || gameState.completed || !cursor) return;
      go(toNextClue(puzzle, gameState.cells, cursor, back));
    },
    [gameState, cursor, puzzle, go]
  );

  const completeGame = useCallback(
    (gs: CrosswordGameState) => {
      if (completionSaved.current) return;
      completionSaved.current = true;
      setShowResult(true);
      // Fresh completion only — the load effect shows a saved result silently.
      if (gs.won) {
        setCelebrate(true);
        play("win");
        haptic("success");
      }

      if (user?.uid) {
        const result = {
          date: gs.date,
          won: gs.won,
          elapsedSeconds: gs.elapsedSeconds,
          checksUsed: gs.checksUsed,
          revealsUsed: gs.revealsUsed,
          wordsFound: countCrosswordSolvedWords(gs.solvedWords, puzzle),
          totalWords: puzzle.words.length,
          timestamp: Date.now(),
        };
        const oldGamesPlayed = stats?.gamesPlayed ?? 0;
        saveResult(user.uid, result)
          .then(() => loadStats(user.uid))
          .then((s) => {
            if (s) {
              setStats(s);
              const tierUp = detectTierUp("crossword-player", oldGamesPlayed, s.gamesPlayed);
              if (tierUp) setBadgeTierUp({ tier: tierUp, count: s.gamesPlayed });
              syncAchievementsAfterGame(user.uid).catch(() => {});
            }
          })
          .catch(notifyGameSaveFailure);
      }

      if (profile) {
        createCrosswordFeedEvent(
          profile,
          "completed",
          gs.date,
          gs.won,
          countCrosswordSolvedWords(gs.solvedWords, puzzle),
          puzzle.words.length,
          gs.elapsedSeconds,
          gs.checksUsed,
          gs.revealsUsed,
        ).catch((err) => console.error("Crossword feed event failed:", err));
      }
    },
    [user?.uid, profile, puzzle, stats?.gamesPlayed, play, haptic]
  );

  const handleLetterInput = useCallback(
    (letter: string) => {
      if (!gameState || gameState.completed || !cursor) return;
      const { cells: newCells, cursor: next } = typed(puzzle, gameState.cells, cursor, letter);
      go(next);
      if (newCells === gameState.cells) return;

      const newSolved = solvedWords(puzzle, newCells);
      const allCorrect = newSolved.length === puzzle.words.length;
      const newState: CrosswordGameState = {
        ...gameState,
        cells: newCells,
        solvedWords: newSolved,
        completed: allCorrect,
        won: allCorrect,
      };

      setGameState(newState);
      saveGameState(newState);
      setCheckedCells(new Set()); // Clear checks on new input
      setLastTypedKey(`${cursor.row},${cursor.col}`);
      if (!allCorrect && isFull(puzzle, newCells)) setNote("Not everything is right yet. Check shows what isn't.");

      // Word-solve moment: diff via isCrosswordWordSolved (handles legacy numeric
      // IDs in old saves). On full completion completeGame owns the win chord.
      const newlySolved = puzzle.words.filter(
        (w) => isCrosswordWordSolved(newSolved, w) && !isCrosswordWordSolved(gameState.solvedWords, w)
      );
      if (!allCorrect) {
        if (newlySolved.length > 0) {
          play("correct");
          haptic("success");
          setJustSolvedCells(new Set(newlySolved.flatMap(cellsOf).map(([r, c]) => `${r},${c}`)));
          // Token guard: a second word solved inside the window must not have its
          // pulse truncated by the first word's clear timer.
          const token = ++solvedFxSeq.current;
          setTimeout(() => {
            if (solvedFxSeq.current === token) setJustSolvedCells(new Set());
          }, 700);
        } else {
          play("click");
        }
      }

      if (allCorrect) completeGame(newState);
    },
    [gameState, cursor, puzzle, go, completeGame, play, haptic]
  );

  const handleBackspace = useCallback(() => {
    if (!gameState || gameState.completed || !cursor) return;
    const { cells: newCells, cursor: next } = erased(puzzle, gameState.cells, cursor);
    go(next);
    if (newCells === gameState.cells) return;
    const newState = { ...gameState, cells: newCells, solvedWords: solvedWords(puzzle, newCells) };
    setGameState(newState);
    saveGameState(newState);
  }, [gameState, cursor, puzzle, go]);

  const handleClueClick = useCallback(
    (number: number, direction: Direction) => {
      const w = puzzle.words.find((pw) => pw.number === number && pw.direction === direction);
      if (!w || !gameState || gameState.completed) return;
      go(intoWord(w, gameState.cells));
      focusPuzzle();
    },
    [puzzle, gameState, go]
  );

  // Letters count wherever the focus is. Tab and the arrow keys only in the puzzle: elsewhere they lead through the page.
  const handleKey = (e: KeyboardEvent) => {
    if (!gameState || gameState.completed || !cursor || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : document.body;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const isLetter = /^[a-z]$/i.test(e.key);
    if (isLetter || e.key === "Backspace") {
      e.preventDefault();
      if (!isLetter) handleBackspace();
      else if (!e.repeat) handleLetterInput(e.key.toUpperCase());
      focusPuzzle();
    } else if (gridBox.current?.contains(target)) {
      if (ARROWS[e.key]) go(moved(puzzle, cursor, ...ARROWS[e.key]));
      else if (e.key === "Tab") handleNextClue(e.shiftKey);
      else if (e.key === "Escape") (target as HTMLElement).blur();
      else return;
      e.preventDefault();
    }
  };
  const handleKeyRef = useRef(handleKey);
  useEffect(() => {
    handleKeyRef.current = handleKey;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleKeyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleCheck = useCallback(() => {
    if (!gameState || gameState.completed) return;
    const wrong = new Set<string>();
    for (let r = 0; r < puzzle.height; r++) {
      for (let c = 0; c < puzzle.width; c++) {
        const cell = gameState.cells[r]?.[c];
        const sol = puzzle.solution[r][c];
        if (sol !== null && cell?.letter && cell.letter !== sol) {
          wrong.add(`${r},${c}`);
        }
      }
    }
    setCheckedCells(wrong);
    if (wrong.size > 0) {
      play("wrong");
      haptic("error");
      setCheckSeq((s) => s + 1); // retriggers the shake on repeat Checks
      setNote(wrong.size === 1 ? "1 letter isn't right." : `${wrong.size} letters aren't right.`);
    } else {
      play("correct"); // all clear so far
      setNote("Everything is right so far.");
    }
    const newState = { ...gameState, checksUsed: gameState.checksUsed + 1 };
    setGameState(newState);
    saveGameState(newState);
    showGrid();
  }, [gameState, puzzle, play, haptic, showGrid]);

  const handleRevealWord = useCallback(() => {
    if (!gameState || gameState.completed || !cursor || !word) return;
    const cells = cellsOf(word);
    const newCells = gameState.cells.map((row) => row.map((cl) => ({ ...cl })));
    cells.forEach(([r, c], i) => (newCells[r][c] = { letter: word.word[i], revealed: true }));

    const newSolved = solvedWords(puzzle, newCells);
    const allCorrect = newSolved.length === puzzle.words.length;

    const newState: CrosswordGameState = {
      ...gameState,
      cells: newCells,
      solvedWords: newSolved,
      revealsUsed: gameState.revealsUsed + 1,
      completed: allCorrect,
      won: allCorrect,
    };

    setGameState(newState);
    saveGameState(newState);
    // Reveal overwrites any letters Check flagged — clear the stale red marks.
    setCheckedCells(new Set());
    setNote(null);
    showGrid(word.row);

    // Reveal cascade: the word's letters flip in one by one. When the reveal
    // finishes the puzzle, completeGame plays the win chord instead — don't stack.
    if (!allCorrect) {
      play("reveal");
      haptic("flip");
    }
    setRevealCells(new Map(cells.map(([r, c], i) => [`${r},${c}`, i])));
    const token = ++revealFxSeq.current;
    setTimeout(() => {
      if (revealFxSeq.current === token) setRevealCells(null);
      // On to the next word, unless the player has gone somewhere already
      setCursor((at) => (at === cursor ? toNextClue(puzzle, newCells, cursor) : at));
    }, 900);

    if (allCorrect) completeGame(newState);
  }, [gameState, cursor, word, puzzle, completeGame, play, haptic, showGrid]);

  if (!gameState) {
    return (
      <div className="mx-auto max-w-lg sm:p-4">
        <div className="animate-pulse bg-fab-surface border border-fab-border rounded-lg h-80" />
      </div>
    );
  }

  const isRunning = !gameState.completed;
  const clue = (
    <CurrentClue word={word} note={note} onNext={() => handleNextClue()} onPrevious={() => handleNextClue(true)} />
  );
  const hints = (
    <div className="flex gap-2">
      <button
        onClick={handleCheck}
        disabled={!gameState.cells.some((row) => row.some((cell) => cell.letter))}
        className="flex-1 px-3 py-2 text-xs font-medium rounded-lg bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text hover:border-fab-gold/50 transition-colors disabled:opacity-40"
      >
        Check
      </button>
      <button
        onClick={handleRevealWord}
        disabled={!word || isCrosswordWordSolved(gameState.solvedWords, word)}
        className="flex-1 px-3 py-2 text-xs font-medium rounded-lg bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text hover:border-fab-gold/50 transition-colors disabled:opacity-40"
      >
        Reveal Word
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-lg sm:p-4">
      <GameNav current="crossword" />

      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-fab-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
          </svg>
          <h1 className="text-lg font-bold text-fab-text">FaB Crossword</h1>
          <span className="text-xs text-fab-muted">{dayName(dateStr)}</span>
        </div>
        <div className="flex items-center gap-2">
          {!gameState.completed && (
            <span className="text-sm font-mono text-fab-muted tabular-nums">
              {formatTime(gameState.elapsedSeconds)}
            </span>
          )}
          <span className="text-[10px] text-fab-dim">
            {puzzle.words.length} words
          </span>
        </div>
      </div>

      {isRunning && (isTouch ? hints : <div className="rounded-lg border border-fab-border bg-fab-surface">{clue}</div>)}

      {/* Grid */}
      <div className="my-3">
        <CrosswordGrid
          puzzle={puzzle}
          gameState={gameState}
          cursor={isRunning ? cursor : null}
          onCellClick={handleCellClick}
          box={gridBox}
          maxHeight={isRunning && isTouch ? "100svh - 16rem" : undefined}
          checkedCells={checkedCells}
          justSolvedCells={justSolvedCells}
          revealCells={revealCells}
          checkSeq={checkSeq}
          celebrateWave={celebrate}
          lastTypedKey={lastTypedKey}
        />
      </div>

      {isRunning && !isTouch && hints}

      {/* In the place of a phone's own keys: at the bottom of the screen, where the tab bar makes room for
          them (globals.css). Not on a phone that lies on its side, there they would leave none for the puzzle. */}
      {isRunning && isTouch && (
        <div
          ref={keysBox}
          data-letter-keys
          className="z-[55] mx-[calc(50%-50vw)] border-t border-fab-border bg-fab-bg px-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:mx-0 md:rounded-t-xl md:border-x [@media(min-height:440px)]:sticky [@media(min-height:440px)]:bottom-0"
        >
          {clue}
          <LetterKeys onLetter={handleLetterInput} onErase={handleBackspace} />
        </div>
      )}

      {/* Result */}
      {showResult && gameState.completed && (
        <GameOver slug="crossword">
          <CrosswordResult
            gameState={gameState}
            puzzle={puzzle}
            stats={stats}
            onShare={() => setShowShare(true)}
            celebrate={celebrate}
          />
        </GameOver>
      )}

      {/* Clues */}
      <CrosswordClues
        puzzle={puzzle}
        solvedWords={gameState.solvedWords}
        activeClueNumber={(isRunning && word?.number) || null}
        activeDirection={word?.direction ?? "across"}
        onClueClick={handleClueClick}
      />

      {/* Share modal */}
      {showShare && (
        <CrosswordShareCard
          gameState={gameState}
          puzzle={puzzle}
          onClose={() => setShowShare(false)}
          onShared={() => triggerShared(gameState)}
        />
      )}

      {badgeTierUp && (
        <BadgeTierUpPopup badgeId="crossword-player" badgeName="Wordsmith" tier={badgeTierUp.tier} count={badgeTierUp.count} onClose={() => setBadgeTierUp(null)} />
      )}

      {/* Admin reset */}
      {isAdmin && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                localStorage.removeItem(`crossword-${dateStr}`);
              }
              const fresh = createFreshGameState(dateStr, puzzle);
              setGameState(fresh);
              setShowResult(false);
              setShowShare(false);
              setCursor(start(puzzle, fresh.cells));
              setNote(null);
              setCheckedCells(new Set());
              setCelebrate(false);
              setJustSolvedCells(new Set());
              setRevealCells(null);
              setLastTypedKey(null);
              completionSaved.current = false;
            }}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text hover:border-fab-gold/50 transition-colors"
          >
            Reset Puzzle
          </button>
        </div>
      )}
    </div>
  );
}
