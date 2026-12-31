"use client";
import { useState, useRef, useEffect } from "react";
import { allHeroes, searchHeroes, getHeroesForFormat, searchHeroesOutsideFormat } from "@/lib/heroes";
import { CloseIcon } from "@/components/icons/NavIcons";
import type { HeroInfo } from "@/types";

interface HeroSelectProps {
  value: string;
  onChange: (heroName: string) => void;
  label: string;
  format?: string;
  /** Show a "Clear hero" option at the top of the dropdown */
  allowClear?: boolean;
  /** For a field that appears because somebody pressed something to choose a hero */
  startOpen?: boolean;
}

export function HeroSelect({ value, onChange, label, format, allowClear, startOpen = false }: HeroSelectProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(startOpen);
  const [highlighted, setHighlighted] = useState(0);
  const [openUpward, setOpenUpward] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const pool = format ? getHeroesForFormat(format) : allHeroes;
  const results: HeroInfo[] = query.trim()
    ? searchHeroes(query, format)
    : pool;
  // Heroes the search would have found if the format weren't filtering. Listed
  // as unselectable hints (capped — "a" matches a lot) so a rules exclusion
  // reads as one instead of as an empty, apparently-broken dropdown.
  const excluded = format ? searchHeroesOutsideFormat(query, format) : [];
  const shownExcluded = excluded.slice(0, 6);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      // Delay slightly to ensure the input is rendered (when switching from value display to input)
      requestAnimationFrame(() => inputRef.current?.focus());
      // Check if dropdown should open upward (near bottom of viewport)
      if (wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        setOpenUpward(spaceBelow < 280);
      }
    }
  }, [isOpen]);

  useEffect(() => {
    setHighlighted(0);
  }, [query]);

  function handleSelect(hero: HeroInfo) {
    onChange(hero.name);
    setQuery("");
    setIsOpen(false);
  }

  function commitQueryIfUnambiguous() {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return false;
    const exact = results.find((hero) => hero.name.toLowerCase() === trimmed);
    const unique = results.length === 1 ? results[0] : undefined;
    const hero = exact || unique;
    if (!hero) return false;
    handleSelect(hero);
    return true;
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter" && results[highlighted]) {
      e.preventDefault();
      handleSelect(results[highlighted]);
    } else if (e.key === "Tab") {
      commitQueryIfUnambiguous();
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <label className="block text-sm font-medium text-fab-muted mb-1">
        {label}
      </label>
      <div
        className="flex items-center gap-2 bg-fab-surface border border-fab-border rounded-md px-3 py-2 cursor-text"
        onClick={() => {
          inputRef.current?.focus();
          setIsOpen(true);
        }}
      >
        {value && !isOpen ? (
          <div className="flex items-center gap-2 flex-1">
            <span className="text-fab-text">{value}</span>
            <button
              type="button"
              aria-label={`Clear ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setQuery("");
              }}
              className="-m-1.5 ml-auto rounded p-1.5 text-fab-dim hover:text-fab-muted"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onBlur={() => {
              window.setTimeout(() => {
                if (wrapperRef.current?.contains(document.activeElement)) return;
                commitQueryIfUnambiguous();
                setIsOpen(false);
              }, 0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search heroes..."
            className="flex-1 bg-transparent outline-none text-fab-text placeholder:text-fab-dim text-sm"
            role="combobox"
            aria-label={label}
            aria-expanded={isOpen && (results.length > 0 || shownExcluded.length > 0 || !!allowClear)}
            aria-controls="hero-select-options"
            aria-activedescendant={results[highlighted] ? `hero-option-${highlighted}` : undefined}
          />
        )}
      </div>
      {isOpen && (results.length > 0 || shownExcluded.length > 0 || allowClear) && (
        <div id="hero-select-options" role="listbox" className={`absolute z-50 w-full max-h-60 overflow-y-auto bg-fab-surface border border-fab-border rounded-md shadow-lg ${openUpward ? "bottom-full mb-1" : "mt-1"}`}>
          {allowClear && !query.trim() && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setQuery("");
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors ${
                highlighted === -1
                  ? "bg-fab-gold/15 text-fab-gold"
                  : "text-fab-dim hover:bg-fab-surface-hover"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span className="font-medium">No hero (clear)</span>
            </button>
          )}
          {results.map((hero, i) => (
            <button
              key={hero.cardIdentifier}
              id={`hero-option-${i}`}
              role="option"
              aria-selected={i === highlighted}
              type="button"
              onClick={() => handleSelect(hero)}
              className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors ${
                i === highlighted
                  ? "bg-fab-gold/15 text-fab-gold"
                  : "text-fab-text hover:bg-fab-surface-hover"
              }`}
            >
              <span className="font-medium">{hero.name}</span>
              <span className="text-fab-dim text-xs">
                {hero.classes.join(" / ")}
                {hero.young ? " (Young)" : ""}
              </span>
            </button>
          ))}
          {shownExcluded.length > 0 && (
            <div className="border-t border-fab-border/60">
              <p className="px-3 pt-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-fab-dim">
                Not legal in {format}
              </p>
              {shownExcluded.map((hero) => (
                <div
                  key={hero.cardIdentifier}
                  className="px-3 py-1.5 text-sm text-fab-dim flex items-center gap-2 cursor-not-allowed"
                  title={`${hero.name} is not legal in ${format}. Legal in: ${hero.legalFormats.join(", ")}`}
                >
                  <span className="line-through">{hero.name}</span>
                  <span className="text-xs">{hero.legalFormats.join(", ")}</span>
                </div>
              ))}
              <p className="px-3 pt-1 pb-2 text-[11px] text-fab-dim">
                Set the format to &ldquo;Other&rdquo; to record one anyway.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
