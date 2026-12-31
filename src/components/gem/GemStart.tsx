"use client";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { GemProgress, GemTrouble } from "./GemState";

/** For players without matches whose browser has the extension: their whole history with one click. */
export function GemStart() {
  const { extension, reading, memory, setOn } = useGemUpdate();
  if (!extension) return null;
  const nothingThere = !!memory.checkedAt && !memory.trouble;
  return (
    <section className="rounded-xl border border-fab-gold/40 bg-fab-surface p-4 sm:p-5">
      <h2 className="text-lg font-bold text-fab-text">Your GEM history is one click away</h2>
      <p className="mt-1 max-w-prose text-sm leading-6 text-fab-muted">
        Your extension is ready. It reads your matches on GEM with your own sign-in there, and new ones come in by
        themselves from then on. Your password stays with GEM.
      </p>
      {reading ? (
        <GemProgress {...reading} />
      ) : (
        <>
          {memory.trouble && (
            <p role="status" className="mt-3 text-sm text-fab-muted">
              <GemTrouble trouble={memory.trouble} otherGemId={memory.otherGemId} />
            </p>
          )}
          {nothingThere && (
            <p role="status" className="mt-3 text-sm text-fab-muted">
              GEM has no matches with results for you yet. They&apos;ll come in once you&apos;ve played an event.
            </p>
          )}
          <button
            type="button"
            onClick={() => setOn(true, { anew: true })}
            className="mt-4 min-h-11 rounded-md bg-fab-gold px-6 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
          >
            {memory.checkedAt || memory.trouble ? "Try again" : "Get my matches"}
          </button>
        </>
      )}
    </section>
  );
}
