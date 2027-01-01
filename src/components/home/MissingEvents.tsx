"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { askFor, keptAnswer, putAway } from "@/lib/missing-events-kept";

const day = (date: string) => {
  const year = Number(date.slice(0, 4)) === new Date().getFullYear() ? undefined : "numeric";
  return new Date(date).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year });
};

/**
 * At the top of the home page: how many events the player has played since their last import. Their
 * opponents have imported them, so the site knows, and without a word the player would take old
 * numbers for the current ones.
 */
export function MissingEvents({ uid, count }: { uid: string; count: number }) {
  const [missing, setMissing] = useState(() => keptAnswer(uid, count));

  useEffect(() => {
    if (missing !== undefined) return;
    let gone = false;
    askFor(uid, count).then(
      (answer) => !gone && setMissing(answer),
      () => {}, // nobody waits for it
    );
    return () => {
      gone = true;
    };
  }, [uid, count, missing]);

  if (!missing) return null;
  const { since, events, matches } = missing;
  const one = events === 1;
  return (
    <section
      aria-label="Events that aren't here yet"
      data-missing-events="" // so the pack below doesn't ask the same again
      className="flex items-start gap-3 rounded-lg border border-fab-gold/40 bg-fab-surface px-4 py-3"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-base font-bold text-fab-text">
            {events} of your events since {day(since)} {one ? "isn't" : "aren't"} here yet
          </h2>
          <p className="mt-0.5 text-sm text-fab-muted">
            {matches === 1 ? "An opponent has" : "Your opponents have"} already imported{" "}
            {matches === 1 ? "a match" : `${matches} matches`} against you from {one ? "it" : "them"}. Import again, and
            your stats are up to date.
          </p>
        </div>
        <Link
          href="/import"
          className="inline-flex min-h-11 shrink-0 items-center rounded-md bg-fab-gold px-5 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
        >
          Import {one ? "it" : "them"}
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          putAway(uid);
          setMissing(null);
        }}
        aria-label="Put this away"
        className="-mr-1.5 -mt-1 shrink-0 rounded-md p-1.5 text-fab-dim transition-colors hover:bg-fab-surface-hover hover:text-fab-text"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </section>
  );
}
