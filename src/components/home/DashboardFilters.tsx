"use client";

import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { TIER_LABELS } from "@/lib/events";

interface DashboardFiltersProps {
  formats: string[];
  eventTypes: string[];
  heroes: string[];
  /** Optional venue list. When provided (and non-empty), a Venue select is shown. */
  venues?: string[];
  filterFormat: string;
  filterEventType: string;
  filterTier: string;
  filterHero: string;
  filterVenue?: string;
  onFormatChange: (v: string) => void;
  onEventTypeChange: (v: string) => void;
  onTierChange: (v: string) => void;
  onHeroChange: (v: string) => void;
  onVenueChange?: (v: string) => void;
  onReset?: () => void;
  showHeader?: boolean;
}

const selectClass =
  "bg-fab-bg/70 border border-fab-border rounded-lg px-3 py-2.5 text-sm text-fab-text outline-none focus:border-fab-gold/50 transition-colors w-full";

export function DashboardFilters({
  formats,
  eventTypes,
  heroes,
  venues,
  filterFormat,
  filterEventType,
  filterTier,
  filterHero,
  filterVenue = "all",
  onFormatChange,
  onEventTypeChange,
  onTierChange,
  onHeroChange,
  onVenueChange,
  onReset,
  showHeader = false,
}: DashboardFiltersProps) {
  const [open, setOpen] = useState(false);
  const hasVenue = !!venues && venues.length > 0 && !!onVenueChange;
  const tierName =
    filterTier === "rated"
      ? "Rated"
      : filterTier === "unrated"
        ? "Unrated"
        : (TIER_LABELS[Number(filterTier)] ?? filterTier);
  const chosen = [
    [filterTier, tierName],
    [filterFormat, filterFormat],
    [filterEventType, filterEventType],
    [filterHero, filterHero.split(",")[0]],
    ...(hasVenue ? [[filterVenue, filterVenue]] : []),
  ]
    .filter(([value]) => value !== "all")
    .map(([, label]) => label);
  const activeCount = chosen.length;
  // One column more with the venues, and one for the button that resets
  const columns = {
    "4": "md:grid-cols-4",
    "5": "md:grid-cols-5",
    "4+": "md:grid-cols-[repeat(4,minmax(0,1fr))_auto]",
    "5+": "md:grid-cols-[repeat(5,minmax(0,1fr))_auto]",
  }[`${hasVenue ? 5 : 4}${activeCount > 0 && onReset ? "+" : ""}` as const];

  const list = (label: string, value: string, onChange: (v: string) => void, options: React.ReactNode) => {
    const select = (
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {options}
      </select>
    );
    if (!showHeader) return select;
    return (
      <label className="min-w-0">
        <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-fab-dim">{label}</span>
        {select}
      </label>
    );
  };

  return (
    <section
      aria-label="Filter these stats"
      className={
        showHeader
          ? "rounded-xl border border-fab-border/80 bg-fab-surface/80 shadow-[0_14px_38px_rgba(0,0,0,0.14)] sm:p-3"
          : "rounded-xl border border-fab-border/80 bg-fab-surface/80 sm:border-0! sm:bg-transparent! sm:bg-none! sm:shadow-none!"
      }
    >
      {/* Phones: one line, and the lists only when they are wanted */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="dashboard-filters"
        onClick={() => setOpen(!open)}
        className={`flex min-h-11 w-full items-center gap-2 px-3 text-sm font-semibold sm:hidden ${activeCount > 0 ? "text-fab-gold" : "text-fab-text"}`}
      >
        <SlidersHorizontal aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">
          {activeCount > 0 ? chosen.join(", ") : "Filter these stats"}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-fab-dim transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id="dashboard-filters"
        className={`grid grid-cols-2 gap-2 ${columns} ${open ? "max-sm:px-3 max-sm:pb-3" : "max-sm:hidden"}`}
      >
        {list(
          "Tier",
          filterTier,
          onTierChange,
          <>
            <option value="all">All Tiers</option>
            {[4, 3, 2, 1].map((t) => (
              <option key={t} value={String(t)}>
                {TIER_LABELS[t]}
              </option>
            ))}
            <option disabled>------</option>
            <option value="rated">Rated Only</option>
            <option value="unrated">Unrated Only</option>
          </>,
        )}
        {list(
          "Format",
          filterFormat,
          onFormatChange,
          <>
            <option value="all">All Formats</option>
            {formats.map((f) => (
              <option key={f} value={f}>
                {f === "Classic Constructed" ? "CC" : f}
              </option>
            ))}
          </>,
        )}
        {list(
          "Event",
          filterEventType,
          onEventTypeChange,
          <>
            <option value="all">All Events</option>
            {eventTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </>,
        )}
        {list(
          "Hero",
          filterHero,
          onHeroChange,
          <>
            <option value="all">All Heroes</option>
            {heroes.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </>,
        )}
        {hasVenue &&
          list(
            "Venue",
            filterVenue,
            onVenueChange!,
            <>
              <option value="all">All Venues</option>
              {venues!.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </>,
          )}
        {activeCount > 0 && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="col-span-2 inline-flex min-h-[42px] items-center justify-center self-end rounded-lg border border-fab-border bg-fab-bg/70 px-3 py-2 text-xs font-bold text-fab-muted transition-colors hover:border-fab-gold/40 hover:text-fab-gold md:col-span-1"
          >
            Reset filters
          </button>
        )}
      </div>
    </section>
  );
}
