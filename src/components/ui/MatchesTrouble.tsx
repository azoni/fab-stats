"use client";
import { ErrorState } from "./ErrorState";

/** Instead of a page about the player's own matches when they couldn't be loaded. An empty page
 *  would tell somebody with a long history to import their first match. */
export function MatchesTrouble({ onRetry }: { onRetry: () => Promise<void> }) {
  return (
    <ErrorState
      title="Couldn't load your matches"
      detail="Your match history is safe — this is a connection problem, not a data problem."
      // The error stays up while the retry is in flight, and goes away once the list is there
      onRetry={() => onRetry().catch(() => {})}
    />
  );
}
