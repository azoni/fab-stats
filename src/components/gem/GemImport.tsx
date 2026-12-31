"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useMatches } from "@/hooks/useMatches";
import { findExtension } from "@/lib/gem-extension";
import type { PasteImportResult } from "@/lib/gem-paste-import";
import type { Trouble } from "@/lib/gem-update-state";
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
  const [reading, setReading] = useState<{ page: number; pages: number } | null>(null);
  const [problem, setProblem] = useState<{ trouble: Trouble; otherGemId?: string } | null>(null);
  const [nothing, setNothing] = useState(false);
  const hasMatches = matches.length > 0;
  if (!isLoaded) return null;

  async function read(everything: boolean) {
    setReading({ page: 0, pages: 0 });
    setProblem(null);
    setNothing(false);
    const { readFromGem, troubleIn } = await import("@/lib/gem-update");
    try {
      const onProgress = (page: number, pages: number) => setReading({ page, pages });
      const result = await readFromGem({ user, profile }, { everything, onProgress });
      if (result.totalMatches > 0) onRead(result, !everything);
      else setNothing(true);
    } catch (e) {
      setProblem(troubleIn(e));
    } finally {
      setReading(null);
    }
  }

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
