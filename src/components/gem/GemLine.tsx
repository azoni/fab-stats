"use client";
import { useState } from "react";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { asksForSignIn } from "@/lib/gem-update-state";
import { GemStateLine } from "./GemState";

/** How the updates from GEM stand, or the offer to turn them on. Nothing if the player declined, or
 *  while GemSignIn says it at the top of the page. */
export function GemLine({ className = "" }: { className?: string }) {
  const { extension, memory, setOn } = useGemUpdate();
  if (!extension || memory.on === false || asksForSignIn(memory)) return null;
  if (memory.on) return <GemStateLine className={`px-1 ${className}`} />;
  return (
    <div className={`rounded-md border border-fab-gold/30 bg-fab-gold/[0.06] p-3 text-left ${className}`}>
      <p className="text-sm font-semibold text-fab-text">New matches can come in by themselves</p>
      <p className="mt-0.5 text-xs leading-5 text-fab-muted">
        When you open FaB Stats here, your extension looks at your history on GEM and adds what&apos;s new. It uses your
        own sign-in there, and your password stays with GEM.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOn(true)}
          className="min-h-9 rounded-md bg-fab-gold px-4 text-xs font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
        >
          Turn on
        </button>
        <button
          type="button"
          onClick={() => setOn(false)}
          className="min-h-9 rounded-md px-3 text-xs font-semibold text-fab-dim transition-colors hover:text-fab-text"
        >
          Not now
        </button>
      </div>
    </div>
  );
}

/** After an import by hand: the offer, unless the player has decided before. */
export function GemOffer({ className }: { className?: string }) {
  const { memory } = useGemUpdate();
  const [undecided] = useState(memory.on === undefined);
  return undecided ? <GemLine className={className} /> : null;
}
