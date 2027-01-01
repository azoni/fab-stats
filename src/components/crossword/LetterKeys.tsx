"use client";

import { useRef, type SyntheticEvent } from "react";

const ROWS = [
  { letters: "QWERTYUIOP", first: "" },
  { letters: "ASDFGHJKL", first: "col-start-2" },
  { letters: "ZXCVBNM", first: "col-start-4" },
];
const DELETE = "Delete letter";
const KEY =
  "flex h-[6.4vh] max-h-12 min-h-[38px] touch-manipulation select-none items-center justify-center rounded-md bg-fab-text/12 text-[17px] font-semibold text-fab-text active:bg-fab-gold active:text-fab-bg";

const keyUnder = (e: SyntheticEvent) => (e.target as Element).closest<HTMLElement>("[data-key]")?.dataset.key;

/**
 * Letters to tap on a phone or tablet. Their own keyboards are no help here: Android's don't tell
 * the page which key was pressed, and they would cover half of the puzzle.
 *
 * A key counts when the finger leaves it, as on a phone's own: a swipe that begins here only scrolls.
 * With two thumbs, the second one coming down counts the key under the first, or a word typed fast
 * would have its letters in the order in which the thumbs leave.
 */
export function LetterKeys({ onLetter, onErase }: { onLetter: (letter: string) => void; onErase: () => void }) {
  const held = useRef<{ key: string; finger: number } | null>(null);
  const lastUp = useRef(-1000);

  const type = (key: string) => (key === DELETE ? onErase() : onLetter(key));
  const countHeld = () => {
    const key = held.current?.key;
    held.current = null;
    if (key) type(key);
  };

  return (
    <div
      role="group"
      aria-label="Letters"
      className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-x-[5px] gap-y-1.5"
      onPointerDown={(e) => {
        const key = keyUnder(e);
        if (!key) return;
        e.preventDefault();
        if (held.current?.finger !== e.pointerId) countHeld();
        held.current = { key, finger: e.pointerId };
      }}
      onPointerUp={(e) => {
        lastUp.current = e.timeStamp;
        if (held.current?.finger === e.pointerId) countHeld();
      }}
      onPointerCancel={(e) => {
        if (held.current?.finger === e.pointerId) held.current = null;
      }}
      onClick={(e) => {
        // The click that follows is the same press. One that comes alone is a screen reader's or a keyboard's.
        const key = keyUnder(e);
        if (key && e.timeStamp - lastUp.current > 1000) type(key);
      }}
    >
      {ROWS.map(({ letters, first }) =>
        [...letters].map((letter, i) => (
          <button key={letter} type="button" data-key={letter} className={`${KEY} col-span-2 ${i === 0 ? first : ""}`}>
            {letter}
          </button>
        )),
      )}
      <button type="button" data-key={DELETE} aria-label={DELETE} className={`${KEY} col-span-3`}>
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9.75L14.25 12m0 0l2.25 2.25M14.25 12l2.25-2.25M14.25 12L12 14.25m-2.58 4.92l-6.375-6.375a1.125 1.125 0 010-1.59L9.42 4.83c.211-.211.498-.33.796-.33H19.5a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-9.284c-.298 0-.585-.119-.796-.33z"
          />
        </svg>
      </button>
    </div>
  );
}
