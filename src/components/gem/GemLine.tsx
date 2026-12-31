"use client";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { GemStateLine } from "./GemState";

/** On the home page, under the buttons for GEM and for importing: how the updates stand, or
 *  the offer to turn them on. */
export function GemLine() {
  const { extension, memory, setOn } = useGemUpdate();
  if (!extension || memory.on === false) return null;
  if (memory.on) return <GemStateLine className="mt-2.5 px-1" />;
  return (
    <div className="mt-2.5 rounded-md border border-fab-gold/30 bg-fab-gold/[0.06] p-3">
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
