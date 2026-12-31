"use client";

import { useMemo, useRef } from "react";
import { MatchCard } from "./MatchCard";
import { MATCH_ORDERS, MatchFilters } from "./MatchFilters";
import { MatchResult, type MatchRecord, type MatchUpdates } from "@/types";
import { localDate } from "@/lib/constants";
import { filterMatchHistory, getMatchFilterOptions, hasMatchFilters } from "@/lib/match-history";
import { useMatchHistoryFilters } from "@/hooks/useMatchHistoryFilters";
import { EmptyState } from "@/components/ui/EmptyState";
import { PhoneSort } from "@/components/stats/ListFilters";
import { SummaryStrip } from "@/components/stats/SummaryStrip";

const PAGE_SIZE = 25;
const PAGE_BUTTON =
  "min-h-11 rounded-md border border-fab-border bg-fab-surface px-3 text-sm font-medium text-fab-muted outline-none transition-colors hover:text-fab-text focus-visible:ring-2 focus-visible:ring-fab-gold/50 disabled:cursor-not-allowed disabled:opacity-30 sm:min-h-9";

interface MatchListProps {
  matches: MatchRecord[];
  matchOwnerUid?: string;
  enableComments?: boolean;
  editable?: boolean;
  onUpdateMatch?: (id: string, updates: MatchUpdates) => Promise<void>;
  onDeleteMatch?: (id: string) => Promise<void>;
  missingGemId?: boolean;
  obfuscateOpponents?: boolean;
}

export function MatchList({ matches, matchOwnerUid, enableComments, editable, onUpdateMatch, onDeleteMatch, missingGemId, obfuscateOpponents = false }: MatchListProps) {
  const { filters, setFilters, setQuery, clearFilters } = useMatchHistoryFilters();
  const resultsRef = useRef<HTMLParagraphElement>(null);

  const options = useMemo(() => getMatchFilterOptions(matches), [matches]);
  // Without the chosen result: the numbers on the result buttons describe the same search
  const scoped = useMemo(
    () => filterMatchHistory(matches, filters, { includeResult: false, obfuscateOpponents }),
    [matches, filters, obfuscateOpponents],
  );
  const filtered = useMemo(
    () => (filters.result ? scoped.filter((m) => m.result === filters.result) : scoped),
    [scoped, filters.result],
  );
  const counts = useMemo(() => {
    const byResult: Record<string, number> = { "": scoped.length };
    for (const m of scoped) byResult[m.result] = (byResult[m.result] || 0) + 1;
    return byResult;
  }, [scoped]);

  // Stats from filtered matches (reflects current view)
  const stats = useMemo(() => {
    const count = (result: MatchResult) => filtered.filter((m) => m.result === result).length;
    const wins = count(MatchResult.Win);
    const losses = count(MatchResult.Loss);
    const draws = count(MatchResult.Draw);
    const played = wins + losses + draws;
    return { wins, losses, draws, byes: count(MatchResult.Bye), winRate: played > 0 ? (wins / played) * 100 : 0 };
  }, [filtered]);

  const narrowed = hasMatchFilters(filters);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(filters.page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageMatches = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  function goToPage(page: number) {
    setFilters({ page });
    resultsRef.current?.focus({ preventScroll: true });
    resultsRef.current?.scrollIntoView({ block: "start" });
  }

  function clearFromEmptyList() {
    clearFilters();
    resultsRef.current?.focus({ preventScroll: true });
  }

  return (
    <div>
      <MatchFilters
        filters={filters}
        options={options}
        counts={counts}
        hideNames={obfuscateOpponents}
        onChange={setFilters}
        onSearch={setQuery}
        onClear={clearFilters}
      />

      {filtered.length > 0 && <SummaryStrip {...stats} className="mb-3" />}

      {/* Match count */}
      <div className="mb-2 flex items-center justify-between gap-3">
        <p ref={resultsRef} role="status" tabIndex={-1} className="scroll-mt-24 text-xs text-fab-dim outline-none">
          {filtered.length > 0
            ? `Showing ${startIdx + 1}-${Math.min(startIdx + PAGE_SIZE, filtered.length)} of ${filtered.length} match${filtered.length !== 1 ? "es" : ""}`
            : "No matches"}
          {narrowed && ` (${matches.length} in total)`}
        </p>
        {filtered.length > 1 && (
          <PhoneSort value={filters.sort} options={MATCH_ORDERS} onChange={(sort) => setFilters({ sort })} />
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matches found"
          subtitle="Try another player, hero, or event, or clear your filters."
          action={{ label: "Clear filters", onClick: clearFromEmptyList }}
        />
      ) : (
        <>
          {/* Match list with date separators */}
          <div className="space-y-1.5">
            {pageMatches.map((match, idx) => {
              const prevMatch = idx > 0 ? pageMatches[idx - 1] : null;
              const showDate = !prevMatch || match.date !== prevMatch.date;

              return (
                <div key={match.id}>
                  {showDate && (
                    <div className={`flex items-center gap-3 pb-1 ${idx > 0 ? "pt-3" : ""}`}>
                      <span className="text-xs font-medium text-fab-dim whitespace-nowrap">
                        {localDate(match.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                      </span>
                      <div className="flex-1 h-px bg-gradient-to-r from-fab-border/60 to-transparent" />
                    </div>
                  )}
                  <MatchCard
                    match={match}
                    matchOwnerUid={matchOwnerUid}
                    enableComments={enableComments}
                    editable={editable}
                    onUpdateMatch={onUpdateMatch}
                    onDeleteMatch={onDeleteMatch}
                    missingGemId={missingGemId}
                    obfuscateOpponents={obfuscateOpponents}
                  />
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Pages of matches" className="flex items-center justify-center gap-3 mt-4">
              <button type="button" onClick={() => goToPage(safePage - 1)} disabled={safePage <= 1} className={PAGE_BUTTON}>
                Previous
              </button>
              <span className="text-sm text-fab-dim">
                Page {safePage} of {totalPages}
              </span>
              <button type="button" onClick={() => goToPage(safePage + 1)} disabled={safePage >= totalPages} className={PAGE_BUTTON}>
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
