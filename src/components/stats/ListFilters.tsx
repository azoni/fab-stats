"use client";

import { SlidersHorizontal } from "lucide-react";

interface FilterButtonProps {
  open: boolean;
  /** How many filters narrow the list right now */
  active: number;
  /** Id of the box with the filters */
  controls: string;
  onClick: () => void;
}

/**
 * Opens the filters on phones, where they would push the list off the first screen.
 * Wide screens always show them, and don't show this button.
 */
export function FilterButton({ open, active, controls, onClick }: FilterButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      className={`flex min-h-11 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-fab-gold/50 sm:hidden ${
        open || active > 0
          ? "border-fab-gold/40 bg-fab-gold/10 text-fab-gold"
          : "border-fab-border bg-fab-surface text-fab-text"
      }`}
    >
      <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
      Filters{active > 0 && ` (${active})`}
    </button>
  );
}

interface FilterPillsProps {
  value: string;
  /** What to choose from, beside "All" */
  options: string[];
  onChange: (value: string) => void;
}

/** One of a few, for example the format. More than fit are scrolled sideways. */
export function FilterPills({ value, options, onChange }: FilterPillsProps) {
  return (
    <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-fab-border bg-fab-bg p-0.5 scrollbar-hide">
      {["all", ...options].map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors sm:px-2 sm:py-0.5 sm:text-[11px] ${
            value === option ? "bg-fab-surface text-fab-text shadow-sm" : "text-fab-dim hover:text-fab-muted"
          }`}
        >
          {option === "all" ? "All" : option === "Classic Constructed" ? "CC" : option}
        </button>
      ))}
    </div>
  );
}

interface PhoneSortProps<T extends string> {
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
}

/** The order of a list on phones, beside the number of results. Wide screens have buttons for it. */
export function PhoneSort<T extends string>({ value, options, onChange }: PhoneSortProps<T>) {
  return (
    <select
      aria-label="Sort"
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className="min-h-9 shrink-0 rounded-md border border-fab-border bg-fab-surface px-2 text-fab-text outline-none focus-visible:ring-2 focus-visible:ring-fab-gold/50 sm:hidden"
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
