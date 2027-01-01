"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useGameFx } from "@/components/games/fx";
import { getHeroByName, getHeroPortraitUrl, searchHeroes } from "@/lib/heroes";
import { heroThumbUrl, nextHeroPicture } from "@/lib/image-cdn";
import type { Clue, GuessWithClues, Trait } from "@/lib/heroguesser/types";
import type { HeroInfo } from "@/types";

/** Widths are shares of the row: on a phone it's 45 pixels for one. */
const COLUMNS: { trait: Trait; label: string; width: number }[] = [
  { trait: "class", label: "Class", width: 1.6 },
  { trait: "talent", label: "Talent", width: 1.45 },
  { trait: "age", label: "Age", width: 1 },
  { trait: "life", label: "Life", width: 0.9 },
  { trait: "intellect", label: "Int", width: 0.6 },
  { trait: "formats", label: "Format", width: 1 },
  { trait: "debut", label: "Debut", width: 1.15 },
];
const GRID = { gridTemplateColumns: COLUMNS.map(({ width }) => `minmax(0, ${width}fr)`).join(" ") };

const CLUE_COLOR: Record<Clue["result"], string> = {
  correct: "bg-fab-win font-bold text-fab-bg",
  close: "bg-yellow-500/20 font-semibold text-yellow-400",
  wrong: "bg-fab-loss/15 font-semibold text-fab-loss",
};

/** Where the longest words may be divided on a narrow screen */
const divide = (text: string) => text.replace(/(Mechano|Shape|Necro|Illusion|Adjudi)(?=[a-z])/g, "$1\u00ad");

function ClueCell({ trait, clue, delay }: { trait: Trait; clue: Clue; delay: number | null }) {
  const Arrow = clue.arrow === "up" ? ArrowUp : ArrowDown;
  const [up, down] = trait === "debut" ? ["later", "earlier"] : ["higher", "lower"];
  return (
    <div
      className={`flex min-h-9 items-center justify-center gap-px rounded px-0.5 py-1 text-center text-[11px] leading-tight ${CLUE_COLOR[clue.result]} ${delay === null ? "" : "game-flip-in"}`}
      style={delay === null ? undefined : { animationDelay: `${delay}s` }}
    >
      <span className="min-w-0">{divide(clue.text)}</span>
      {clue.arrow && (
        <Arrow className="h-3 w-3 shrink-0" strokeWidth={2.5} aria-label={clue.arrow === "up" ? up : down} />
      )}
    </div>
  );
}

export function HeroGuesserBoard({
  guesses,
  maxGuesses,
  heroPool,
  completed,
  onGuess,
}: {
  guesses: GuessWithClues[];
  maxGuesses: number;
  heroPool: HeroInfo[];
  completed: boolean;
  onGuess: (heroName: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const input = useRef<HTMLDivElement>(null);
  const { play, haptic } = useGameFx();
  // The rows that are there at the beginning don't turn over, only new ones do
  const [before] = useState(guesses.length);

  const canBeGuessed = new Set(heroPool.map((h) => h.name));
  for (const { heroName } of guesses) canBeGuessed.delete(heroName);
  const hits = isOpen && search.trim() ? searchHeroes(search).filter((h) => canBeGuessed.has(h.name)) : [];

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!input.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  function guess(name: string) {
    play("flip");
    haptic("flip");
    onGuess(name);
    setSearch("");
    setIsOpen(false);
  }

  function move(by: number) {
    const to = (highlighted + by + hits.length) % hits.length;
    setHighlighted(to);
    document.getElementById(`heroguesser-option-${to}`)?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (hits.length === 0) return;
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Enter") guess(hits[highlighted].name);
    else if (e.key === "Escape") setIsOpen(false);
    else return;
    e.preventDefault();
  }

  return (
    <div className="space-y-3">
      {!completed && (
        <div ref={input} className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setHighlighted(0);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={`Guess ${guesses.length + 1} of ${maxGuesses}: type a hero or a class`}
            className="h-11 w-full rounded-lg border border-fab-border bg-fab-bg px-3 text-sm text-fab-text focus:border-fab-gold focus:outline-none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            role="combobox"
            aria-label="Guess a hero"
            aria-expanded={hits.length > 0}
            aria-controls="heroguesser-options"
            aria-activedescendant={hits.length > 0 ? `heroguesser-option-${highlighted}` : undefined}
          />
          {isOpen && search.trim() && (
            <div
              id="heroguesser-options"
              role="listbox"
              className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-fab-border bg-fab-surface shadow-xl"
            >
              {hits.length === 0 && <p className="px-3 py-3 text-sm text-fab-muted">No hero left with that name.</p>}
              {hits.map((h, i) => (
                <button
                  key={h.name}
                  id={`heroguesser-option-${i}`}
                  role="option"
                  aria-selected={i === highlighted}
                  onClick={() => guess(h.name)}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${i === highlighted ? "bg-fab-gold/15" : "hover:bg-fab-surface-hover"}`}
                >
                  <HeroPicture name={h.name} className="h-8 w-8" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-fab-text">{h.name}</span>
                    <span className="block truncate text-[11px] text-fab-muted">
                      {[h.classes.join(", "), h.young ? "Young" : "Adult"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {guesses.length > 0 && (
        <div className="space-y-2">
          <div className="grid gap-1 text-center text-[10px] font-medium text-fab-muted" style={GRID}>
            {COLUMNS.map(({ trait, label }) => (
              <div key={trait}>{label}</div>
            ))}
          </div>
          {/* The newest on top, next to where it was typed: on a small phone the sixth would be out of sight */}
          {guesses
            .map(({ heroName, clues }, i) => (
              <div key={heroName}>
                <p className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-fab-text">
                  <HeroPicture name={heroName} className="h-6 w-6" />
                  <span className="truncate">{heroName}</span>
                </p>
                <div className="grid gap-1" style={GRID}>
                  {COLUMNS.map(({ trait }, column) => (
                    <ClueCell
                      key={trait}
                      trait={trait}
                      clue={clues[trait]}
                      delay={i >= before && i === guesses.length - 1 ? column * 0.09 : null}
                    />
                  ))}
                </div>
              </div>
            ))
            .reverse()}
        </div>
      )}
    </div>
  );
}

function HeroPicture({ name, className }: { name: string; className: string }) {
  const portrait = getHeroPortraitUrl(name);
  const card = getHeroByName(name)?.imageUrl;
  return (
    <img
      src={heroThumbUrl(portrait || card)}
      alt=""
      className={`shrink-0 rounded object-cover object-top ${className}`}
      onError={(e) => {
        nextHeroPicture(e.currentTarget, portrait, heroThumbUrl(card));
      }}
    />
  );
}
