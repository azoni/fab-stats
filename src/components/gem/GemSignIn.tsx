"use client";
import { RefreshCw, X } from "lucide-react";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { asksForSignIn, lookOnShow } from "@/lib/gem-update-state";
import { SignInAtGem } from "./GemState";

const DAY = 24 * 60 * 60_000;

/** The day of the last look that worked, if that wasn't just now */
function lastLook(checkedAt: number | undefined, now: number): string | null {
  if (!checkedAt || now - checkedAt < DAY) return null;
  return new Date(checkedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * GEM has signed the player out, so nothing comes in by itself any more. It says so where the new
 * matches would be: at the top of the home page, until the player signs in there or puts it away.
 */
export function GemSignIn() {
  const { signInLater, ...state } = useGemUpdate();
  const { extension, memory } = state;
  if (!extension || !asksForSignIn(memory)) return null;
  const since = lastLook(memory.checkedAt, memory.triedAt ?? 0);
  return (
    <section
      aria-label="Sign in at GEM"
      className="flex items-start gap-3 rounded-lg border border-fab-gold/40 bg-fab-surface px-4 py-3"
    >
      {lookOnShow(state) ? (
        <p role="status" className="flex min-h-11 flex-1 items-center gap-2.5 text-sm text-fab-text">
          <RefreshCw aria-hidden="true" className="h-4 w-4 animate-spin text-fab-gold motion-reduce:animate-none" />
          Looking for new matches on GEM
        </p>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-72">
              <h2 className="text-base font-bold text-fab-text">You&apos;re not signed in at GEM in this browser</h2>
              <p className="mt-0.5 text-sm text-fab-muted">
                {since
                  ? `Sign in there, and what you've played since ${since} comes in by itself.`
                  : "Sign in there, and your new matches come in by themselves."}
              </p>
            </div>
            <SignInAtGem className="inline-flex min-h-11 shrink-0 items-center rounded-md bg-fab-gold px-5 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light">
              Sign in at GEM
            </SignInAtGem>
          </div>
          <button
            type="button"
            onClick={signInLater}
            aria-label="Put this away"
            className="-mr-1.5 -mt-1 shrink-0 rounded-md p-1.5 text-fab-dim transition-colors hover:bg-fab-surface-hover hover:text-fab-text"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </>
      )}
    </section>
  );
}
