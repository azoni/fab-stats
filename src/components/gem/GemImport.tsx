"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { useMatches } from "@/hooks/useMatches";
import { onceThere, troubleIn, type Trouble } from "@/lib/gem-extension";
import type { PasteImportResult } from "@/lib/gem-paste-import";
import { showSigningIn } from "@/lib/gem-update-state";
import { GemProgress, GemTrouble, SignInAtGem } from "./GemState";

const BUTTON = "inline-flex min-h-11 items-center rounded-md px-5 text-sm transition-colors";
const GOLD = `${BUTTON} bg-fab-gold font-bold text-fab-bg hover:bg-fab-gold-light`;
const PLAIN = `${BUTTON} border border-fab-border font-semibold text-fab-text hover:border-fab-gold/45 hover:text-fab-gold`;

interface GemImportProps {
  /** Hands over what GEM had. `onlyNew`: the player asked for what's missing here, not for everything. */
  onRead: (result: PasteImportResult, onlyNew: boolean) => void;
}

/**
 * On the import page, if the browser has our extension: gets the matches from GEM without a
 * detour over there. The player sees them before anything is saved, as with every other way.
 * `children` stand here for as long as there is no extension.
 */
export function GemImport({ children, ...props }: GemImportProps & { children?: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => onceThere(() => setReady(true)), []);
  return ready ? <FromGem {...props} /> : children;
}

function FromGem({ onRead }: GemImportProps) {
  const { user, profile } = useAuth();
  const { matches, isLoaded } = useMatches();
  const { signingIn } = useGemUpdate();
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
              {problem ? <GemTrouble {...problem} hasButton /> : "GEM has no matches with results for you yet."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {problem?.trouble === "signed-out" ? (
              <>
                <SignInAtGem className={GOLD}>Sign in at GEM</SignInAtGem>
                <button type="button" onClick={() => void read(problem.everything)} className={PLAIN}>
                  Try again
                </button>
              </>
            ) : (
              <>
                {hasMatches && (
                  <button type="button" onClick={() => void read(false)} className={GOLD}>
                    Get new matches
                  </button>
                )}
                <button type="button" onClick={() => void read(true)} className={hasMatches ? PLAIN : GOLD}>
                  {hasMatches ? "Read my whole history" : "Get my matches"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
