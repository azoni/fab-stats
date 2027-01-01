"use client";

import type { PlacedWord } from "@/lib/crossword/types";

function Arrow({ back = false, onClick }: { back?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={back ? "Previous clue" : "Next clue"}
      className="flex w-11 shrink-0 touch-manipulation items-center justify-center text-fab-muted transition-colors hover:text-fab-text"
    >
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d={back ? "M15.75 19.5L8.25 12l7.5-7.5" : "M8.25 4.5l7.5 7.5-7.5 7.5"}
        />
      </svg>
    </button>
  );
}

/** The clue of the word that is being filled in, with a way to the next one. `note` takes its place for a moment. */
export function CurrentClue({
  word,
  note,
  onNext,
  onPrevious,
}: {
  word?: PlacedWord;
  note: string | null;
  onNext: () => void;
  onPrevious: () => void;
}) {
  return (
    <div className="flex items-stretch">
      <Arrow back onClick={onPrevious} />
      <p
        aria-live="polite"
        className="flex min-h-11 flex-1 items-center justify-center text-center text-[13px] leading-snug text-fab-text"
      >
        {note ?? (
          <span>
            <span className="font-bold text-fab-gold">
              {word?.number} {word?.direction === "down" ? "Down" : "Across"}
            </span>{" "}
            {word?.clue}
          </span>
        )}
      </p>
      <Arrow onClick={onNext} />
    </div>
  );
}
