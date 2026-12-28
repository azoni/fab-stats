"use client";

import { useState } from "react";

interface DateFilterProps {
  label: string;
  value: string;
  onChange: (date: string) => void;
  /** Id of the message that explains what is wrong with the date. */
  errorId?: string;
}

/** The first or last day of a filter, picked or typed. */
export function DateFilter({ label, value, onChange, errorId }: DateFilterProps) {
  const [typed, setTyped] = useState(value);
  const [applied, setApplied] = useState(value);
  if (value !== applied) {
    // Changed somewhere else: "Clear filters", the Back button
    setApplied(value);
    setTyped(value);
  }

  return (
    <label className="block min-w-0 text-[13px] font-medium text-fab-muted">
      {label}
      <input
        type="date"
        max="9999-12-31"
        value={typed}
        onChange={(event) => {
          const date = event.target.value;
          setTyped(date);
          // While 2026 is typed, the browser reports the years 0002, 0020 and 0202 first
          if (!date || date >= "1000") onChange(date);
        }}
        onBlur={() => setTyped(value)}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className="mt-1 block min-h-11 w-full min-w-0 rounded-md border border-fab-border bg-fab-surface px-3 py-2 text-sm font-normal text-fab-text outline-none focus-visible:ring-2 focus-visible:ring-fab-gold/50 sm:min-h-9 sm:py-1.5"
      />
    </label>
  );
}
