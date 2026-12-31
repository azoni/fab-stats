"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { DateFilter } from "@/components/matches/DateFilter";
import { MatchFilterSelect } from "@/components/matches/MatchFilterSelect";
import { FilterButton } from "@/components/stats/ListFilters";
import {
  hasMatchFilters,
  type getMatchFilterOptions,
  type MatchFilterOption,
  type MatchHistoryFilters,
} from "@/lib/match-history";
import { MatchResult } from "@/types";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-fab-gold/50";
const FIELD = `min-h-11 rounded-md border border-fab-border bg-fab-surface text-fab-text sm:min-h-9 ${FOCUS}`;
const SEARCH_PAUSE_MS = 200;

const RESULTS = [
  { value: "", label: "All", active: "bg-fab-muted/15 border-fab-muted/40 text-fab-text" },
  { value: MatchResult.Win, label: "Wins", active: "bg-fab-win/15 border-fab-win/40 text-fab-win" },
  { value: MatchResult.Loss, label: "Losses", active: "bg-fab-loss/15 border-fab-loss/40 text-fab-loss" },
  { value: MatchResult.Draw, label: "Draws", active: "bg-fab-draw/15 border-fab-draw/40 text-fab-draw" },
  { value: MatchResult.Bye, label: "Byes", active: "bg-fab-muted/15 border-fab-muted/40 text-fab-muted" },
];

export const MATCH_ORDERS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
] as const satisfies { id: MatchHistoryFilters["sort"]; label: string }[];

/** A choice as the list shows it. The match behind an old link can be gone. */
function describe(options: MatchFilterOption[], value: string): string {
  const option = options.find((item) => item.value === value);
  return option ? [option.label, option.detail].filter(Boolean).join(" · ") : "not in your matches";
}

interface MatchFiltersProps {
  filters: MatchHistoryFilters;
  options: ReturnType<typeof getMatchFilterOptions>;
  /** Matches per result, "" for all of them. Leaves out only the chosen result. */
  counts: Record<string, number>;
  hideNames: boolean;
  onChange: (patch: Partial<MatchHistoryFilters>) => void;
  onSearch: (query: string) => void;
  onClear: () => void;
}

export function MatchFilters({ filters, options, counts, hideNames, onChange, onSearch, onClear }: MatchFiltersProps) {
  const id = useId();
  const boxRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // The list follows once the typing pauses
  const [text, setText] = useState(filters.query);
  const [searched, setSearched] = useState(filters.query);
  const pause = useRef<number | undefined>(undefined);
  if (filters.query !== searched) {
    setSearched(filters.query);
    setText(filters.query);
  }
  useEffect(() => () => window.clearTimeout(pause.current), []);

  function type(next: string) {
    setText(next);
    window.clearTimeout(pause.current);
    pause.current = window.setTimeout(() => onSearch(next), SEARCH_PAUSE_MS);
  }

  function emptySearch() {
    window.clearTimeout(pause.current);
    setText("");
  }

  /** The pressed button goes away with its filter. The search field would open the keyboard on phones. */
  function focusBox() {
    boxRef.current?.focus({ preventScroll: true });
  }

  const more = [filters.format, filters.eventType, filters.venue, filters.missing, filters.from, filters.to];
  const moreCount = more.filter(Boolean).length;
  const [openAtFirst] = useState(moreCount > 0);
  const [unfolded, setUnfolded] = useState(false);
  const datesSwapped = !!filters.from && !!filters.to && filters.from > filters.to;

  const chips = (
    [
      ["hero", filters.hero && `Your hero: ${describe(options.heroes, filters.hero)}`],
      [
        "opponentHero",
        filters.opponentHero && `Opponent hero: ${describe(options.opponentHeroes, filters.opponentHero)}`,
      ],
      [
        "opponent",
        filters.opponent && `Player: ${hideNames ? "name hidden" : describe(options.opponents, filters.opponent)}`,
      ],
      ["event", filters.event && `Event: ${describe(options.events, filters.event)}`],
      ["format", filters.format && `Format: ${filters.format}`],
      ["eventType", filters.eventType && `Event type: ${filters.eventType}`],
      ["venue", filters.venue && `Venue: ${filters.venue}`],
      ["missing", filters.missing && (filters.missing === "no-hero" ? "No hero set" : "No opponent hero")],
      ["from", filters.from && `From: ${filters.from}`],
      ["to", filters.to && `Through: ${filters.to}`],
    ] satisfies [keyof MatchHistoryFilters, string][]
  ).filter(([, label]) => label);

  return (
    <div className="mb-4 space-y-3">
      <section
        ref={boxRef}
        tabIndex={-1}
        aria-label="Filter matches"
        className="space-y-3 outline-none max-sm:border-0! max-sm:bg-transparent! max-sm:bg-none! max-sm:shadow-none! sm:rounded-lg sm:border sm:border-fab-border sm:bg-fab-surface/30 sm:p-4"
      >
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fab-dim"
            />
            <input
              ref={searchRef}
              type="search"
              aria-label="Search matches"
              autoComplete="off"
              spellCheck={false}
              value={text}
              onChange={(event) => type(event.target.value)}
              placeholder={hideNames ? "Search heroes, events…" : "Search players, heroes, events…"}
              className={`${FIELD} w-full min-w-0 text-ellipsis pl-9 pr-11 text-sm placeholder:text-fab-dim [&::-webkit-search-cancel-button]:appearance-none`}
            />
            {text && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  emptySearch();
                  onChange({ query: "" });
                  searchRef.current?.focus();
                }}
                className={`absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-md text-fab-muted hover:text-fab-text ${FOCUS}`}
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </div>
          <FilterButton
            open={unfolded}
            active={chips.length}
            controls={`${id}-filters`}
            onClick={() => setUnfolded(!unfolded)}
          />
        </div>

        <div id={`${id}-filters`} className={`space-y-3 ${unfolded ? "" : "max-sm:hidden"}`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MatchFilterSelect
              label="Your hero"
              value={filters.hero}
              onChange={(hero) => onChange({ hero })}
              options={options.heroes}
              allLabel="All heroes"
            />
            <MatchFilterSelect
              label="Opponent hero"
              value={filters.opponentHero}
              onChange={(opponentHero) => onChange({ opponentHero })}
              options={options.opponentHeroes}
              allLabel="All heroes"
            />
            {hideNames ? (
              <div className="min-w-0">
                <p className="mb-1 text-[13px] font-medium text-fab-muted">Opponent player</p>
                <p className="flex min-h-11 items-center text-sm text-fab-dim sm:min-h-9">Names hidden</p>
              </div>
            ) : (
              <MatchFilterSelect
                label="Opponent player"
                value={filters.opponent}
                onChange={(opponent) => onChange({ opponent })}
                options={options.opponents}
                allLabel="All players"
              />
            )}
            <MatchFilterSelect
              label="Event"
              value={filters.event}
              onChange={(event) => onChange({ event })}
              options={options.events}
              allLabel="All events"
            />
          </div>

          <details className="group" open={openAtFirst}>
            <summary
              className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-sm text-fab-muted hover:text-fab-text sm:min-h-9 [&::-webkit-details-marker]:hidden ${FOCUS}`}
            >
              <span aria-hidden="true" className="text-fab-gold group-open:rotate-90">
                ▸
              </span>
              Format, event type, venue & dates
              {moreCount > 0 && <span className="text-fab-gold">({moreCount})</span>}
            </summary>
            <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-3">
              <MatchFilterSelect
                label="Format"
                value={filters.format}
                onChange={(format) => onChange({ format })}
                options={options.formats}
                allLabel="All formats"
              />
              <MatchFilterSelect
                label="Event type"
                value={filters.eventType}
                onChange={(eventType) => onChange({ eventType })}
                options={options.eventTypes}
                allLabel="All event types"
              />
              <MatchFilterSelect
                label="Venue"
                value={filters.venue}
                onChange={(venue) => onChange({ venue })}
                options={options.venues}
                allLabel="All venues"
              />
              <label className="block min-w-0 text-[13px] font-medium text-fab-muted">
                Missing data
                <select
                  value={filters.missing}
                  onChange={(event) => onChange({ missing: event.target.value })}
                  className={`${FIELD} mt-1 block w-full min-w-0 px-3 text-sm font-normal`}
                >
                  <option value="">All matches</option>
                  <option value="no-hero">No hero set</option>
                  <option value="no-opp-hero">No opponent hero</option>
                </select>
              </label>
              <DateFilter
                label="From"
                value={filters.from}
                onChange={(from) => onChange({ from })}
                errorId={datesSwapped ? `${id}-dates` : undefined}
              />
              <DateFilter
                label="Through"
                value={filters.to}
                onChange={(to) => onChange({ to })}
                errorId={datesSwapped ? `${id}-dates` : undefined}
              />
            </div>
          </details>
          {datesSwapped && (
            <p id={`${id}-dates`} role="alert" className="text-sm text-fab-loss">
              Choose an end date on or after the start date.
            </p>
          )}
        </div>
      </section>

      {hasMatchFilters(filters) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(([field, label]) => (
            <button
              key={field}
              type="button"
              onClick={() => {
                onChange({ [field]: "" });
                focusBox();
              }}
              aria-label={`Remove filter ${label}`}
              title={label}
              className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border border-fab-gold/25 bg-fab-gold/10 px-2 text-xs text-fab-gold hover:bg-fab-gold/20 ${FOCUS}`}
            >
              <span className="truncate">{label}</span>
              <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              emptySearch();
              onClear();
              focusBox();
            }}
            className={`min-h-9 rounded-md px-2 text-xs font-medium text-fab-gold hover:bg-fab-gold/10 ${FOCUS}`}
          >
            Clear filters
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Filter by result" className="flex flex-wrap gap-1">
          {RESULTS.map((result) => (
            <button
              key={result.value}
              type="button"
              aria-pressed={filters.result === result.value}
              onClick={() => onChange({ result: result.value })}
              className={`min-h-9 rounded-full border px-2 text-xs font-medium transition-colors ${FOCUS} ${
                filters.result === result.value
                  ? result.active
                  : "border-transparent text-fab-muted hover:text-fab-text"
              }`}
            >
              {result.label}
              <span className="ml-1 tabular-nums opacity-70">{counts[result.value] || 0}</span>
            </button>
          ))}
        </div>
        <select
          aria-label="Sort"
          value={filters.sort}
          onChange={(event) => onChange({ sort: event.target.value as MatchHistoryFilters["sort"] })}
          className={`${FIELD} px-2 text-xs max-sm:hidden`}
        >
          {MATCH_ORDERS.map((order) => (
            <option key={order.id} value={order.id}>
              {order.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
