"use client";

import { useMemo } from "react";
import { changeAddress, useAddress } from "@/hooks/useAddress";
import {
  DEFAULT_MATCH_FILTERS,
  readMatchFilters,
  writeMatchFilters,
  type MatchHistoryFilters,
} from "@/lib/match-history";

/** The address owns the view: reloads, copied links and Back bring the same matches again. */
export function useMatchHistoryFilters() {
  const address = useAddress();
  const filters = useMemo(() => readMatchFilters(address), [address]);

  function setFilters(patch: Partial<MatchHistoryFilters>, replace = false) {
    // Starts from the address, so that two changes in a row don't undo each other
    const params = new URLSearchParams(window.location.search);
    changeAddress(writeMatchFilters({ ...readMatchFilters(params), page: 1, ...patch }, params), replace);
  }

  return {
    filters,
    setFilters,
    /** One step for the Back button per search, not one for each pause in typing. */
    setQuery: (query: string) => setFilters({ query }, !!filters.query),
    clearFilters: () => setFilters({ ...DEFAULT_MATCH_FILTERS, sort: filters.sort }),
  };
}
