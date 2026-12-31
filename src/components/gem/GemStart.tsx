"use client";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { lookOnShow } from "@/lib/gem-update-state";
import { GemProgress, GemTrouble, SignInAtGem } from "./GemState";

const BUTTON = "inline-flex min-h-11 items-center rounded-md px-6 text-sm font-bold transition-colors";
const GOLD = `${BUTTON} bg-fab-gold text-fab-bg hover:bg-fab-gold-light`;
const PLAIN = `${BUTTON} text-fab-dim hover:text-fab-text`;

/** For players without matches whose browser has the extension: their whole history with one click. */
export function GemStart() {
  const { setOn, ...state } = useGemUpdate();
  const { extension, memory } = state;
  if (!extension) return null;
  const reading = lookOnShow(state);
  const nothingThere = memory.empty && !memory.trouble;
  const signedOut = memory.trouble === "signed-out";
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
              <GemTrouble trouble={memory.trouble} otherGemId={memory.otherGemId} hasButton />
            </p>
          )}
          {nothingThere && (
            <p role="status" className="mt-3 text-sm text-fab-muted">
              GEM has no matches with results for you yet. They&apos;ll come in once you&apos;ve played an event.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {signedOut && <SignInAtGem className={GOLD}>Sign in at GEM</SignInAtGem>}
            <button type="button" onClick={() => setOn(true, { anew: true })} className={signedOut ? PLAIN : GOLD}>
              {nothingThere || memory.trouble ? "Try again" : "Get my matches"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
