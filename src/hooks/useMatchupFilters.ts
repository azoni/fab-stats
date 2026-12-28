"use client";

import { useMemo } from "react";
import { changeAddress, useAddress } from "@/hooks/useAddress";
import {
  DEFAULT_MATCHUP_FILTERS,
  readMatchupFilters,
  writeMatchupFilters,
  type MatchupFilters,
} from "@/lib/personal-matchups";

export function useMatchupFilters() {
  const address = useAddress();
  const filters = useMemo(() => readMatchupFilters(address), [address]);

  function setFilters(patch: Partial<MatchupFilters>) {
    const current = new URLSearchParams(window.location.search);
    const params = writeMatchupFilters({ ...readMatchupFilters(current), ...patch }, current);
    params.set("scope", "personal");
    changeAddress(params);
  }

  return {
    filters,
    setFilters,
    clearFilters: () => setFilters({ ...DEFAULT_MATCHUP_FILTERS, view: filters.view, order: filters.order }),
  };
}
