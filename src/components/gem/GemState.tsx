"use client";
/** How the updates from GEM stand, in words. */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, Check, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import type { Trouble } from "@/lib/gem-extension";
import { lookOnShow, showSigningIn } from "@/lib/gem-update-state";

const MINUTE = 60_000;

/** "just now", "5 minutes ago", "on Dec 28" */
function ago(then: number, now: number): string {
  const minutes = Math.floor((now - then) / MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `on ${new Date(then).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

/** The time, brought up to date every minute */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const link = "font-semibold text-fab-gold hover:underline";

/** To GEM's sign-in, in a new tab. After it, the extension shows the way back there
 *  (extension/signed-in.js, which goes by the end of the address). */
export function SignInAtGem({ className, children }: { className: string; children: ReactNode }) {
  return (
    <a
      href="https://gem.fabtcg.com/profile/history/?from=fabstats"
      target="_blank"
      rel="noopener"
      onClick={() => showSigningIn(true)}
      className={className}
    >
      {children}
    </a>
  );
}

interface GemTroubleProps {
  trouble: Trouble;
  otherGemId?: string;
  /** There is a button for signing in at GEM beside it, so it needs no link. */
  hasButton?: boolean;
}

/** What went wrong, and what the player can do about it. */
export function GemTrouble({ trouble, otherGemId, hasButton }: GemTroubleProps): ReactNode {
  const { memory } = useGemUpdate();
  const { profile } = useAuth();
  switch (trouble) {
    case "signed-out":
      return (
        <>
          You&apos;re not signed in at GEM in this browser.{" "}
          {hasButton ? "Sign in there" : <SignInAtGem className={link}>Sign in there</SignInAtGem>} and come back, the
          rest happens by itself.
        </>
      );
    case "other-player":
      return !profile?.gemId && !memory.gemId ? (
        <>
          GEM is open for player {otherGemId}, and none of your matches here are from there. Nothing came in. If
          that&apos;s you,{" "}
          <Link href="/import" className={link}>
            import them yourself once
          </Link>
          , and new ones come in from then on.
        </>
      ) : (
        <>
          GEM is open for player {otherGemId}, but you are {profile?.gemId || memory.gemId}. Nothing came in.
          {profile && (
            <>
              {" "}
              If your number is wrong,{" "}
              <Link href="/settings" className={link}>
                change it in the settings
              </Link>
              .
            </>
          )}
        </>
      );
    case "other-account":
      return (
        <>
          GEM is open for player {otherGemId}, who has another account here. Nothing came in. If that&apos;s you,{" "}
          <Link href="/import" className={link}>
            import your matches yourself once
          </Link>
          , and new ones come in from then on. If not, sign in{" "}
          <a href="https://gem.fabtcg.com/" target="_blank" rel="noopener" className={link}>
            at GEM
          </a>{" "}
          with your own account.
        </>
      );
    case "unreadable":
      return "GEM's pages look different from what we know, so nothing came in. We'll need a moment to catch up.";
    case "no-answer":
      return "GEM didn't answer. Please try again in a few minutes.";
    case "failed":
      return "That didn't work. Check your connection and load this page again.";
  }
}

/** How far the reading of a whole history is */
export function GemProgress({ page, pages }: { page: number; pages: number }) {
  return (
    <div className="mt-4" role="status">
      <div className="h-1.5 overflow-hidden rounded-full bg-fab-bg">
        <div
          className="h-full rounded-full bg-fab-gold transition-[width] duration-500"
          style={{ width: `${pages > 0 ? Math.max(4, (page / pages) * 100) : 4}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-fab-muted">
        {page > 0 ? `Reading page ${page} of ${pages}` : "Opening your history on GEM"}
      </p>
    </div>
  );
}

/** One line: how the last look went, and a button for the next one. */
export function GemStateLine({ className = "" }: { className?: string }) {
  const { look, stopWaiting, ...state } = useGemUpdate();
  const { memory } = state;
  const reading = lookOnShow(state);
  const now = useNow();
  const trouble = reading ? undefined : memory.trouble;
  const waiting = reading || trouble ? 0 : Object.keys(memory.waiting ?? {}).length;
  const it = waiting === 1 ? "it" : "them";
  const Icon = reading ? RefreshCw : trouble ? AlertTriangle : Check;
  return (
    <div className={`flex items-start gap-2 text-xs leading-5 text-fab-muted ${className}`}>
      <Icon
        aria-hidden="true"
        className={`mt-0.5 h-4 w-4 shrink-0 ${reading ? "animate-spin text-fab-gold motion-reduce:animate-none" : trouble ? "text-amber-400" : "text-fab-win"}`}
      />
      <div className="min-w-0 flex-1">
        <p role="status">
          {reading ? (
            reading.page > 1 ? (
              `Reading your GEM history, page ${reading.page} of ${reading.pages}`
            ) : (
              "Looking for new matches on GEM"
            )
          ) : trouble ? (
            <GemTrouble trouble={trouble} otherGemId={memory.otherGemId} />
          ) : memory.checkedAt ? (
            `Up to date with GEM, checked ${ago(memory.checkedAt, now)}`
          ) : (
            "New matches from GEM come in by themselves"
          )}
        </p>
        {waiting > 0 && (
          <p>
            {waiting === 1
              ? "1 event from GEM isn't fully here yet."
              : `${waiting} events from GEM aren't fully here yet.`}{" "}
            <Link href="/import" className={link}>
              Look {it} over
            </Link>{" "}
            or{" "}
            <button type="button" onClick={stopWaiting} className={link}>
              leave {it} out
            </button>
            .
          </p>
        )}
      </div>
      {!reading && (
        <button
          type="button"
          onClick={() => {
            // Whoever tries again has signed in there meanwhile
            if (trouble === "signed-out") showSigningIn(true);
            void look();
          }}
          className="-my-1 shrink-0 rounded-md px-2 py-1 font-semibold text-fab-dim transition-colors hover:bg-fab-surface-hover hover:text-fab-gold"
        >
          {trouble ? "Try again" : "Check now"}
        </button>
      )}
    </div>
  );
}
