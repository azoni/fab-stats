"use client";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { useMatches } from "@/hooks/useMatches";
import { findExtension, troubleIn, type Trouble } from "@/lib/gem-extension";
import type { PasteImportResult } from "@/lib/gem-paste-import";
import { showSigningIn } from "@/lib/gem-update-state";
import { GemProgress, GemTrouble } from "./GemState";

interface GemImportProps {
  /** Hands over what GEM had. `onlyNew`: the player asked for what's missing here, not for everything. */
  onRead: (result: PasteImportResult, onlyNew: boolean) => void;
}

/**
 * On the import page, if the browser has our extension: gets the matches from GEM without a
 * detour over there. The player sees them before anything is saved, as with every other way.
 */
export function GemImport(props: GemImportProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let current = true;
    findExtension().then((version) => current && setReady(!!version));
    return () => {
      current = false;
    };
  }, []);
  return ready ? <FromGem {...props} /> : null;
}

function FromGem({ onRead }: GemImportProps) {
  const { user, profile } = useAuth();
  const { matches, isLoaded } = useMatches();
  const { signingIn, stopWaiting } = useGemUpdate();
  const [reading, setReading] = useState<{ page: number; pages: number } | null>(null);
  const [problem, setProblem] = useState<{ trouble: Trouble; otherGemId?: string; everything: boolean } | null>(null);
  const [nothing, setNothing] = useState(false);
  const hasMatches = matches.length > 0;

  // The page takes this away as soon as it shows matches to import, wherever they are from
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  async function read(everything: boolean) {
    setReading({ page: 0, pages: 0 });
    setProblem(null);
    setNothing(false);
    try {
      const { readFromGem } = await import("@/lib/gem-update");
      const onProgress = (page: number, pages: number) => {
        if (!onScreen.current) throw new Error("The player went on without GEM");
        setReading({ page, pages });
      };
      const result = await readFromGem({ user, profile }, { everything, onProgress });
      if (!onScreen.current) return;
      showSigningIn(false);
      stopWaiting();
      if (result.totalMatches > 0) onRead(result, !everything);
      else setNothing(true);
    } catch (e) {
      if (onScreen.current) setProblem({ ...troubleIn(e), everything });
    } finally {
      setReading(null);
    }
  }

  // Back from signing in at GEM: go on where it stopped
  const goOn = useRef(() => {});
  useEffect(() => {
    goOn.current = () => {
      if (problem && document.visibilityState === "visible") void read(problem.everything);
    };
  });
  const waitsForSignIn = signingIn && problem?.trouble === "signed-out";
  useEffect(() => {
    if (!waitsForSignIn) return;
    const isBack = () => goOn.current();
    document.addEventListener("visibilitychange", isBack);
    return () => document.removeEventListener("visibilitychange", isBack);
  }, [waitsForSignIn]);

  if (!isLoaded) return null;

  return (
    <section className="rounded-lg border border-fab-gold/40 bg-fab-surface p-4 sm:p-5">
      <h2 className="text-base font-bold text-fab-text">Get your matches from GEM right here</h2>
      <p className="mt-1 max-w-prose text-sm leading-6 text-fab-muted">
        Your extension is ready. It reads your history with your own sign-in at GEM, and you see everything before
        it&apos;s saved.
      </p>
      {reading ? (
        <GemProgress {...reading} />
      ) : (
        <>
          {(problem || nothing) && (
            <p role="status" className="mt-3 text-sm text-fab-text">
              {problem ? <GemTrouble {...problem} /> : "GEM has no matches with results for you yet."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {hasMatches && (
              <button
                type="button"
                onClick={() => void read(false)}
                className="min-h-11 rounded-md bg-fab-gold px-5 text-sm font-bold text-fab-bg transition-colors hover:bg-fab-gold-light"
              >
                Get new matches
              </button>
            )}
            <button
              type="button"
              onClick={() => void read(true)}
              className={`min-h-11 rounded-md px-5 text-sm transition-colors ${
                hasMatches
                  ? "border border-fab-border font-semibold text-fab-text hover:border-fab-gold/45 hover:text-fab-gold"
                  : "bg-fab-gold font-bold text-fab-bg hover:bg-fab-gold-light"
              }`}
            >
              {hasMatches ? "Read my whole history" : "Get my matches"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
