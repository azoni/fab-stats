"use client";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { MatchList } from "@/components/matches/MatchList";
import { ErrorState } from "@/components/ui/ErrorState";
import type { MatchRecord, MatchUpdates, UserProfile } from "@/types";
import type { User } from "firebase/auth";

interface MatchesTabProps {
  matches: MatchRecord[];
  user: User | null;
  profile: UserProfile | null;
  updateMatch: (id: string, updates: MatchUpdates) => Promise<void>;
  deleteMatch?: (id: string) => Promise<void>;
  hideOpponentNames?: boolean;
  privacyControl?: ReactNode;
  /** From the SAME useMatches instance that owns `matches` (StatsHub's) — a
   *  second hook instance here retried into unrendered state. */
  loadError?: string | null;
  onRetryLoad?: () => Promise<void>;
}

export function MatchesTab({ matches, user, profile, updateMatch, deleteMatch, hideOpponentNames = false, privacyControl, loadError, onRetryLoad }: MatchesTabProps) {
  return (
    <div>
      {matches.length > 0 && (user || privacyControl) && (
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
          {privacyControl}
          {user && (
            <Link
              href="/matches/new"
              className="inline-flex h-9 items-center rounded-md bg-fab-gold px-4 text-sm font-semibold text-fab-bg transition-colors hover:bg-fab-gold-light shrink-0"
            >
              + Log Match
            </Link>
          )}
        </div>
      )}

      {matches.length === 0 && loadError && user ? (
        <ErrorState
          title="Couldn't load your matches"
          detail="Your match history is safe — this is a connection problem, not a data problem."
          // Don't pre-clear the error: it stays up while the retry is in
          // flight (no onboarding flash) and clears itself on success.
          onRetry={() => onRetryLoad?.().catch(() => {})}
        />
      ) : matches.length === 0 ? (
        <div className="text-center py-16 text-fab-dim">
          <img src="/assets/empty-states/no-matches.webp" alt="" className="w-24 h-24 mx-auto mb-4 object-contain opacity-70" />
          <p className="text-lg mb-2">No matches yet</p>
          <p className="text-sm mb-4">
            {user ? "Import your tournament history or log a match manually to get started" : "Sign up to track your Flesh and Blood tournament results"}
          </p>
          <div className="flex gap-3 justify-center flex-wrap">
            {user ? (
              <>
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
              </>
            ) : (
              <Link
                href="/login"
                className="inline-block px-6 py-3 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
              >
                Sign Up to Get Started
              </Link>
            )}
          </div>
        </div>
      ) : (
        <Suspense>
          <MatchList matches={matches} matchOwnerUid={user?.uid} enableComments editable={!!user} onUpdateMatch={updateMatch} onDeleteMatch={deleteMatch} missingGemId={!!user && !profile?.gemId} obfuscateOpponents={hideOpponentNames} />
        </Suspense>
      )}
    </div>
  );
}
