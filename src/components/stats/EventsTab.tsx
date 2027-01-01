"use client";
import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { computeEventStats, computeOverallStats, computePlayoffFinishes, computeBestFinish, eventsWithoutHero, getMatchVenue, getVenueOptions } from "@/lib/stats";
import { deleteFeedEventsForEvent, setPlacementDecklistUrl } from "@/lib/feed";
import { EventCard } from "@/components/events/EventCard";
import { MissingHeroes } from "@/components/heroes/MissingHeroes";
import type { EventStats } from "@/types";
import { localDate } from "@/lib/constants";
import type { MatchRecord, MatchUpdates, UserProfile } from "@/types";
import { QuickEventImportModal } from "@/components/events/QuickEventImportModal";
import { FilterButton, FilterPills, PhoneSort } from "@/components/stats/ListFilters";
import { SummaryStrip } from "@/components/stats/SummaryStrip";
import type { User } from "firebase/auth";

type View = "timeline" | "standings";
type SortKey = "newest" | "oldest" | "best-record" | "highest-winrate";
const PAGE_SIZE = 25;

const EVENT_ORDERS = [
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "best-record", label: "Best Record" },
  { id: "highest-winrate", label: "Best Win %" },
] as const satisfies { id: SortKey; label: string }[];

interface EventsTabProps {
  matches: MatchRecord[];
  user: User | null;
  profile: UserProfile | null;
  updateMatches: (matchIds: string[], updates: MatchUpdates) => Promise<void>;
  deleteMatch: (id: string) => Promise<void>;
  deleteMatches: (matchIds: string[]) => Promise<void>;
  refreshMatches: () => Promise<void>;
  hideOpponentNames?: boolean;
  privacyControl?: ReactNode;
}

export function EventsTab({ matches, user, profile, updateMatches, deleteMatch, deleteMatches, refreshMatches, hideOpponentNames = false, privacyControl }: EventsTabProps) {
  const searchParams = useSearchParams();
  const [filterFormat, setFilterFormat] = useState("all");
  const [filterEventType, setFilterEventType] = useState("all");
  const [filterHero, setFilterHero] = useState("all");
  const [view, setView] = useState<View>("timeline");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [filterTop8, setFilterTop8] = useState(false);
  const [filterDay2, setFilterDay2] = useState(false);
  const [filterVenue, setFilterVenue] = useState("all");
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [settingHeroes, setSettingHeroes] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const handleSetDecklist = useCallback(
    async (event: EventStats, decklistUrl: string | null) => {
      // On every match of the event, which keeps it, and on the placement's feed card if there is one
      await updateMatches(event.matches.map((m) => m.id), { decklistUrl: decklistUrl || undefined });
      if (user) {
        setPlacementDecklistUrl(user.uid, event.eventName, event.eventDate, decklistUrl).catch(console.error);
      }
    },
    [updateMatches, user]
  );

  const handleDeleteEvent = useCallback(
    async (matchIds: string[], eventName: string, eventDate: string) => {
      await deleteMatches(matchIds);
      if (user) {
        deleteFeedEventsForEvent(user.uid, eventName, eventDate).catch(console.error);
      }
    },
    [deleteMatches, user]
  );

  // Refresh match cache on mount to pick up opponent hero updates written to Firestore
  const didRefreshRef = useRef(false);
  useEffect(() => {
    if (!user || didRefreshRef.current) return;
    didRefreshRef.current = true;
    refreshMatches().catch(() => {});
  }, [user, refreshMatches]);

  // Auto-open import modal from ?import=1 (e.g. from navbar "Log Event")
  // Also initialize filters from URL params (e.g. from trends page links)
  useEffect(() => {
    if (searchParams.get("import") === "1") {
      setImportModalOpen(true);
    }
    const urlFormat = searchParams.get("format");
    const urlType = searchParams.get("type");
    const urlHero = searchParams.get("hero");
    const urlVenue = searchParams.get("venue");
    if (urlFormat) setFilterFormat(urlFormat);
    if (urlType) setFilterEventType(urlType);
    if (urlHero) setFilterHero(urlHero);
    if (urlVenue) setFilterVenue(urlVenue);
  }, [searchParams]);

  // Reset to page 1 when filters/search/sort change
  useEffect(() => {
    setPage(1);
  }, [filterFormat, filterEventType, filterHero, filterTop8, filterDay2, filterVenue, search, sortBy]);

  const eventStats = useMemo(() => computeEventStats(matches), [matches]);

  const allFormats = useMemo(() => {
    return [...new Set(eventStats.flatMap((e) => e.formats))].sort();
  }, [eventStats]);

  const allEventTypes = useMemo(() => {
    return [...new Set(eventStats.map((e) => e.eventType).filter(Boolean))] as string[];
  }, [eventStats]);

  const getEventHero = useCallback((event: typeof eventStats[0]): string | null => {
    const heroes = new Set(event.matches.map((m) => m.heroPlayed).filter((h) => h && h !== "Unknown"));
    return heroes.size === 1 ? [...heroes][0]! : null;
  }, []);

  const allHeroes = useMemo(() => {
    const heroes = new Set(eventStats.flatMap((e) => e.matches.map((m) => m.heroPlayed)));
    return [...heroes].filter((h) => h && h !== "Unknown").sort();
  }, [eventStats]);

  const hasUnsetHeroes = useMemo(() => {
    return eventStats.some((e) => !getEventHero(e));
  }, [eventStats, getEventHero]);

  const missingHeroes = useMemo(() => eventsWithoutHero(matches), [matches]);

  const allVenues = useMemo(() => getVenueOptions(eventStats.flatMap((e) => e.matches)), [eventStats]);

  const playoffEventKeys = useMemo(() => {
    const finishes = computePlayoffFinishes(eventStats);
    return new Set(finishes.map((f) => `${f.eventName}|${f.eventDate}`));
  }, [eventStats]);

  const day2EventKeys = useMemo(() => {
    return new Set(
      eventStats
        .filter((e) => e.matches.some((m) => m.day2))
        .map((e) => `${e.eventName}|${e.eventDate}`),
    );
  }, [eventStats]);

  const filtered = useMemo(() => {
    let result = eventStats;
    if (filterFormat !== "all") {
      result = result.filter((e) => e.formats.includes(filterFormat));
    }
    if (filterEventType !== "all") {
      result = result.filter((e) => e.eventType === filterEventType);
    }
    if (filterHero === "none") {
      result = result.filter((e) => !getEventHero(e));
    } else if (filterHero !== "all") {
      result = result.filter((e) => e.matches.some((m) => m.heroPlayed === filterHero));
    }
    if (filterTop8) {
      result = result.filter((e) => playoffEventKeys.has(`${e.eventName}|${e.eventDate}`));
    }
    if (filterDay2) {
      result = result.filter((e) => day2EventKeys.has(`${e.eventName}|${e.eventDate}`));
    }
    if (filterVenue !== "all") {
      result = result.filter((e) => e.matches.some((m) => getMatchVenue(m) === filterVenue));
    }
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter((e) => {
        const haystack = [
          e.eventName, e.venue, ...e.formats, e.eventType, e.eventDate,
          ...e.matches.map((m) => m.opponentName),
        ].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(q);
      });
    }
    return result;
  }, [eventStats, filterFormat, filterEventType, filterHero, filterTop8, filterDay2, filterVenue, playoffEventKeys, day2EventKeys, getEventHero, search]);

  const filteredMatches = useMemo(() => filtered.flatMap((e) => e.matches), [filtered]);
  const summaryStats = useMemo(() => computeOverallStats(filteredMatches), [filteredMatches]);
  const bestFinish = useMemo(() => computeBestFinish(filtered), [filtered]);
  const playoffCount = useMemo(() => computePlayoffFinishes(filtered).length, [filtered]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    switch (sortBy) {
      case "oldest":
        return list.sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
      case "best-record":
        return list.sort((a, b) => (b.wins - b.losses) - (a.wins - a.losses) || b.winRate - a.winRate);
      case "highest-winrate":
        return list.sort((a, b) => b.winRate - a.winRate || b.totalMatches - a.totalMatches);
      default:
        return list.sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());
    }
  }, [filtered, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageEvents = sorted.slice(startIdx, startIdx + PAGE_SIZE);

  const activeFilters =
    [filterFormat, filterEventType, filterHero, filterVenue].filter((value) => value !== "all").length +
    Number(filterTop8) +
    Number(filterDay2);

  function clearFilters() {
    setFilterFormat("all");
    setFilterEventType("all");
    setFilterHero("all");
    setFilterVenue("all");
    setFilterTop8(false);
    setFilterDay2(false);
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="max-sm:hidden">{privacyControl}</div>
        <div className="flex bg-fab-surface border border-fab-border rounded-lg overflow-hidden">
          <button
            onClick={() => setView("timeline")}
            className={`px-3 py-1.5 text-sm font-medium transition-colors ${
              view === "timeline" ? "bg-fab-gold/15 text-fab-gold" : "text-fab-muted hover:text-fab-text"
            }`}
          >
            Timeline
          </button>
          <button
            onClick={() => setView("standings")}
            className={`px-3 py-1.5 text-sm font-medium transition-colors ${
              view === "standings" ? "bg-fab-gold/15 text-fab-gold" : "text-fab-muted hover:text-fab-text"
            }`}
          >
            Standings
          </button>
        </div>
        {missingHeroes.length > 0 && (
          <button
            onClick={() => setSettingHeroes(!settingHeroes)}
            aria-expanded={settingHeroes}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors max-sm:order-last max-sm:w-full ${
              settingHeroes ? "border-fab-gold/40 bg-fab-gold/15 text-fab-gold" : "border-fab-border bg-fab-surface text-fab-text hover:bg-fab-surface-hover"
            }`}
          >
            Set heroes ({missingHeroes.length})
          </button>
        )}
        <button
          onClick={() => setImportModalOpen(true)}
          className="flex items-center gap-1.5 bg-fab-surface border border-fab-border text-fab-text text-sm font-medium rounded-lg px-3 py-1.5 hover:bg-fab-surface-hover transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Import Event
        </button>
      </div>

      {settingHeroes && (
        <MissingHeroes events={missingHeroes} onSet={(ids, hero) => updateMatches(ids, { heroPlayed: hero })} />
      )}

      {/* Summary Stats: one line on phones, tiles on wider screens */}
      {filtered.length > 0 && (
        <SummaryStrip
          className="sm:hidden"
          winRate={summaryStats.overallWinRate}
          wins={summaryStats.totalWins}
          losses={summaryStats.totalLosses}
          draws={summaryStats.totalDraws}
          facts={[
            `${filtered.length} event${filtered.length === 1 ? "" : "s"}`,
            bestFinish ? `Best: ${bestFinish.label}` : `${summaryStats.totalMatches} matches`,
          ]}
        />
      )}
      {filtered.length > 0 && (
        <div className="grid grid-cols-2 gap-3 max-sm:hidden md:grid-cols-4">
          <div className="bg-fab-surface border border-fab-border rounded-lg p-3">
            <p className="text-[10px] text-fab-dim uppercase tracking-wider">Win Rate</p>
            <p className={`text-xl font-bold ${summaryStats.overallWinRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
              {summaryStats.overallWinRate.toFixed(1)}%
            </p>
            <div className="mt-1.5 h-1.5 bg-fab-bg rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${summaryStats.overallWinRate >= 50 ? "bg-fab-win/60" : "bg-fab-loss/60"}`}
                style={{ width: `${summaryStats.overallWinRate}%` }}
              />
            </div>
          </div>
          <div className="bg-fab-surface border border-fab-border rounded-lg p-3">
            <p className="text-[10px] text-fab-dim uppercase tracking-wider">Record</p>
            <p className="text-xl font-bold">
              <span className="text-fab-win">{summaryStats.totalWins}</span>
              <span className="text-fab-dim mx-0.5">-</span>
              <span className="text-fab-loss">{summaryStats.totalLosses}</span>
              {summaryStats.totalDraws > 0 && (
                <>
                  <span className="text-fab-dim mx-0.5">-</span>
                  <span className="text-fab-draw">{summaryStats.totalDraws}</span>
                </>
              )}
            </p>
          </div>
          <div className="bg-fab-surface border border-fab-border rounded-lg p-3">
            <p className="text-[10px] text-fab-dim uppercase tracking-wider">Events</p>
            <p className="text-xl font-bold text-fab-text">{filtered.length}</p>
            <p className="text-[10px] text-fab-dim">{summaryStats.totalMatches} matches</p>
          </div>
          <div className="bg-fab-surface border border-fab-border rounded-lg p-3">
            <p className="text-[10px] text-fab-dim uppercase tracking-wider">
              {bestFinish ? "Best Finish" : "Playoffs"}
            </p>
            {bestFinish ? (
              <>
                <p className="text-lg font-bold text-fab-gold truncate">{bestFinish.label}</p>
                <p className="text-[10px] text-fab-dim truncate">{bestFinish.eventName}</p>
              </>
            ) : (
              <>
                <p className="text-xl font-bold text-fab-text">{playoffCount}</p>
                <p className="text-[10px] text-fab-dim">top 8 finishes</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Search + Filters + Sort */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-sm:min-w-0 max-sm:flex-1">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-fab-dim pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
            className="bg-fab-surface border border-fab-border rounded-md pl-8 pr-3 py-1.5 text-fab-text text-sm placeholder:text-fab-dim focus:outline-none focus:border-fab-gold max-sm:min-h-11 w-full sm:w-44"
          />
        </div>
        <FilterButton
          open={filtersOpen}
          active={activeFilters}
          controls="event-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        />

        <div id="event-filters" className={`${filtersOpen ? "flex" : "hidden"} w-full flex-wrap items-center gap-2 sm:contents`}>
        {allFormats.length > 1 && <FilterPills value={filterFormat} options={allFormats} onChange={setFilterFormat} />}
        {allEventTypes.length > 1 && (
          <FilterPills value={filterEventType} options={allEventTypes} onChange={setFilterEventType} />
        )}

        {(allHeroes.length > 0 || hasUnsetHeroes) && (
          <select
            value={filterHero}
            onChange={(e) => setFilterHero(e.target.value)}
            aria-label="Your hero"
            className="bg-fab-surface border border-fab-border rounded-md px-3 py-1.5 text-fab-text text-sm outline-none max-sm:min-h-11 max-sm:w-[calc(50%-0.25rem)]"
          >
            <option value="all">All Heroes</option>
            {hasUnsetHeroes && <option value="none">No Hero Set</option>}
            {allHeroes.map((h) => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
        )}

        {allVenues.length > 0 && (
          <select
            value={filterVenue}
            onChange={(e) => setFilterVenue(e.target.value)}
            aria-label="Venue"
            className="max-w-full bg-fab-surface border border-fab-border rounded-md px-3 py-1.5 text-fab-text text-sm outline-none max-sm:min-h-11 max-sm:w-[calc(50%-0.25rem)]"
          >
            <option value="all">All Venues</option>
            {allVenues.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        )}

        {playoffEventKeys.size > 0 && (
          <button
            onClick={() => setFilterTop8((v) => !v)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border max-sm:min-h-9 max-sm:px-3 max-sm:text-xs ${
              filterTop8
                ? "bg-fab-gold/15 text-fab-gold border-fab-gold/30"
                : "bg-fab-surface text-fab-dim border-fab-border hover:text-fab-muted"
            }`}
          >
            Top 8s
          </button>
        )}

        {day2EventKeys.size > 0 && (
          <button
            onClick={() => setFilterDay2((v) => !v)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border max-sm:min-h-9 max-sm:px-3 max-sm:text-xs ${
              filterDay2
                ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                : "bg-fab-surface text-fab-dim border-fab-border hover:text-fab-muted"
            }`}
          >
            Day 2
          </button>
        )}

        <div className="sm:hidden">{privacyControl}</div>

        {activeFilters > 0 && (
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-md px-2 py-1 text-xs font-medium text-fab-gold hover:bg-fab-gold/10 max-sm:min-h-9"
          >
            Clear filters
          </button>
        )}
        </div>

        <div className="ml-auto flex gap-1 max-sm:hidden">
          {EVENT_ORDERS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSortBy(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                sortBy === tab.id
                  ? "bg-fab-gold/15 text-fab-gold"
                  : "bg-fab-surface text-fab-muted hover:text-fab-text"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-fab-muted mb-4">
            {eventStats.length === 0
              ? user
                ? "No events yet. Import your match history to see your tournaments here."
                : "Sign up and import your matches to see your tournament history here."
              : "No events match the current filters."}
          </p>
          {eventStats.length > 0 && (
            <button
              type="button"
              onClick={() => { clearFilters(); setSearch(""); }}
              className="min-h-11 rounded-md border border-fab-border bg-fab-surface px-4 text-sm font-semibold text-fab-text transition-colors hover:bg-fab-surface-hover"
            >
              Show all events
            </button>
          )}
          {eventStats.length === 0 && !user && (
            <Link
              href="/login?sign-up"
              className="inline-block px-6 py-3 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
            >
              Sign Up to Get Started
            </Link>
          )}
          {eventStats.length === 0 && user && (
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/import"
                className="inline-block px-6 py-3 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
              >
                Import Matches
              </Link>
              <Link
                href="/matches/new"
                className="inline-block px-6 py-3 rounded-md font-semibold bg-fab-surface border border-fab-border text-fab-text hover:bg-fab-surface-hover transition-colors"
              >
                Log Manually
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 max-sm:mb-2">
            <p className="text-xs text-fab-dim">
              Showing {startIdx + 1}-{Math.min(startIdx + PAGE_SIZE, sorted.length)} of {sorted.length} event{sorted.length !== 1 ? "s" : ""}
            </p>
            {sorted.length > 1 && <PhoneSort value={sortBy} options={EVENT_ORDERS} onChange={setSortBy} />}
          </div>
          {view === "timeline" ? (
          <div className="space-y-2">
            {pageEvents.map((event) => (
              <EventCard key={`${event.eventName}-${event.eventDate}`} event={event} playerName={profile?.displayName || profile?.username} editable={!!user} venues={allVenues} onUpdateMatches={updateMatches} onSetDecklist={handleSetDecklist} onDeleteEvent={handleDeleteEvent} onDeleteMatch={deleteMatch} missingGemId={!!user && !profile?.gemId} obfuscateOpponents={hideOpponentNames} />
            ))}
          </div>
          ) : (
          <div className="bg-fab-surface border border-fab-border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] text-fab-dim uppercase tracking-wider border-b border-fab-border">
                  <th className="text-left px-4 py-3 font-medium">Event</th>
                  <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Date</th>
                  <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Format</th>
                  <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">Type</th>
                  <th className="text-right px-4 py-3 font-medium">Record</th>
                  <th className="text-right px-4 py-3 font-medium w-28">Win Rate</th>
                </tr>
              </thead>
              <tbody>
                {pageEvents.map((event, i) => (
                  <tr
                    key={`${event.eventName}-${event.eventDate}`}
                    className={`border-t border-fab-border/50 hover:bg-fab-surface-hover transition-colors ${i % 2 === 1 ? "bg-fab-bg/30" : ""}`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-fab-text truncate max-w-[220px]">{event.eventName}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-xs text-fab-dim sm:hidden">{localDate(event.eventDate).toLocaleDateString()}</span>
                        {event.venue && event.venue !== "Unknown" && (
                          <span className="text-xs text-fab-dim truncate max-w-[160px]">{event.venue}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-fab-dim text-xs hidden sm:table-cell whitespace-nowrap">
                      {localDate(event.eventDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <div className="flex gap-1 flex-wrap">
                        {event.formats.map((f) => (
                          <span key={f} className="px-2 py-0.5 rounded bg-fab-bg text-fab-dim text-xs">
                            {f === "Classic Constructed" ? "CC" : f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      {event.eventType && event.eventType !== "Other" && (
                        <span className="px-2 py-0.5 rounded bg-fab-bg text-fab-dim text-xs">{event.eventType}</span>
                      )}
                    </td>
                    <td className={`px-4 py-3 text-right font-bold ${
                      event.wins > event.losses ? "text-fab-win" : event.wins < event.losses ? "text-fab-loss" : "text-fab-draw"
                    }`}>
                      {event.wins}-{event.losses}{event.draws > 0 ? `-${event.draws}` : ""}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center gap-2 justify-end">
                        <div className="w-16 h-1.5 bg-fab-bg rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full transition-all ${event.winRate >= 50 ? "bg-fab-win/60" : "bg-fab-loss/60"}`}
                            style={{ width: `${event.winRate}%` }}
                          />
                        </div>
                        <span className={`font-medium text-sm ${event.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                          {event.winRate.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            className="px-3 py-1.5 rounded-md text-sm font-medium bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>
          <span className="text-sm text-fab-dim">
            Page {safePage} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            className="px-3 py-1.5 rounded-md text-sm font-medium bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </div>
      )}

      <QuickEventImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportComplete={refreshMatches}
      />
    </div>
  );
}
