"use client";

import { useRef, type ReactNode } from "react";

const ROWS = [
  { letters: "QWERTYUIOP", first: "" },
  { letters: "ASDFGHJKL", first: "col-start-2" },
  { letters: "ZXCVBNM", first: "col-start-4" },
];

/**
 * Counts when the finger leaves it, as on a phone's own keys: a swipe that begins here only scrolls.
 * The click that follows is the same press. One that comes alone is a screen reader's or a keyboard's.
 */
function Key({
  onPress,
  label,
  className,
  children,
}: {
  onPress: () => void;
  label?: string;
  className: string;
  children: ReactNode;
}) {
  const pressedAt = useRef(-1000);
  return (
    <button
      type="button"
      aria-label={label}
      className={`flex h-[6.4vh] max-h-12 min-h-[38px] touch-manipulation select-none items-center justify-center rounded-md bg-fab-text/12 text-[17px] font-semibold text-fab-text active:bg-fab-gold active:text-fab-bg ${className}`}
      onPointerDown={(e) => e.preventDefault()}
      onPointerUp={(e) => {
        pressedAt.current = e.timeStamp;
        onPress();
      }}
      onClick={(e) => {
        if (e.timeStamp - pressedAt.current > 1000) onPress();
      }}
    >
      {children}
    </button>
  );
}

/**
 * Letters to tap on a phone or tablet. Their own keyboards are no help here: Android's don't tell
 * the page which key was pressed, and they would cover half of the puzzle.
 */
export function LetterKeys({ onLetter, onErase }: { onLetter: (letter: string) => void; onErase: () => void }) {
  return (
    <div role="group" aria-label="Letters" className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-x-[5px] gap-y-1.5">
      {ROWS.map(({ letters, first }) =>
        [...letters].map((letter, i) => (
          <Key key={letter} className={`col-span-2 ${i === 0 ? first : ""}`} onPress={() => onLetter(letter)}>
            {letter}
          </Key>
        )),
      )}
      <Key label="Delete letter" className="col-span-3" onPress={onErase}>
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9.75L14.25 12m0 0l2.25 2.25M14.25 12l2.25-2.25M14.25 12L12 14.25m-2.58 4.92l-6.375-6.375a1.125 1.125 0 010-1.59L9.42 4.83c.211-.211.498-.33.796-.33H19.5a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-9.284c-.298 0-.585-.119-.796-.33z"
          />
        </svg>
      </Key>
    </div>
  );
}
