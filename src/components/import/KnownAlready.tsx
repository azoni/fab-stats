"use client";
import { useRef, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { CountUp } from "@/components/games/fx/CountUp";
import { MetricTile } from "@/components/ui/PageHero";
import { recordOf } from "@/lib/big-finishes";
import { auth } from "@/lib/firebase";
import { readGemId, type KnownMatches } from "@/lib/known-matches";
import { getWrappedSeason } from "@/lib/wrapped";

const LINK = "font-semibold text-fab-gold hover:underline";

interface Answer {
  gemId: string;
  known: KnownMatches | null;
}

// Stays in this tab: from here a visitor goes to sign up, and on a phone everybody goes to the bookmark's page
const KEPT = "fab-known-matches";
function readKept(): Answer | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as Answer | null;
  } catch {
    return null;
  }
}
function keep(answer: Answer) {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(answer));
  } catch {
    // Then they type it in again
  }
}

async function lookUp(gemId: string): Promise<KnownMatches | null> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch("/api/known-matches", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ gemId }),
  });
  if (res.status === 429) throw new Error("That was a lot of tries. Wait a minute, please.");
  if (!res.ok) throw new Error("That didn't work. Please try again.");
  return ((await res.json()) as { known: KnownMatches | null }).known;
}

/**
 * On the import page, for somebody without a match here. It's likely that opponents of theirs have
 * brought in some, and seeing that is a good reason to get the rest.
 */
export function KnownAlready() {
  const [answer, setAnswer] = useState(readKept);
  const [typed, setTyped] = useState(answer?.gemId ?? "");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState("");
  const [changing, setChanging] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function ask(e: FormEvent) {
    e.preventDefault();
    const gemId = readGemId(typed);
    if (!gemId) {
      setProblem("That's not a GEM ID. It's a number, most of them have 8 digits.");
      field.current?.focus();
      return;
    }
    setProblem("");
    setLooking(true);
    try {
      const found = { gemId, known: await lookUp(gemId) };
      keep(found);
      setAnswer(found);
    } catch (error) {
      // A dropped connection has a message of its own in every browser
      setProblem(error instanceof TypeError ? "That didn't work. Are you online?" : (error as Error).message);
    } finally {
      setLooking(false);
    }
  }

  const known = answer?.known;
  const since = known && Object.keys(known.years).sort()[0];
  const columns = known
    ? "xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center"
    : "lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center";
  return (
    <section
      className={`rounded-lg border bg-fab-surface p-4 sm:p-5 ${known ? "border-fab-gold/40" : "border-fab-border"}`}
    >
      <div className={`grid gap-x-10 gap-y-4 ${columns}`}>
        {/* Stays the same element when the answer comes, so that screen readers read it out */}
        <div role="status">
          {known ? (
            <>
              <HowMany {...known} />
              <p className="mt-2 text-xs text-fab-dim">
                GEM ID {answer.gemId}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setChanging(true);
                    setAnswer(null);
                  }}
                  className={`${LINK} ml-1`}
                >
                  Change
                </button>
              </p>
            </>
          ) : (
            <>
              <h2 className="text-balance text-base font-bold text-fab-text">
                {answer ? "No match with this GEM ID yet" : "Some of your matches may be here already"}
              </h2>
              <p className="mt-1 max-w-prose text-pretty text-sm leading-6 text-fab-muted">
                {answer
                  ? "None of your opponents has brought one in so far. Your own import gets your whole history from GEM."
                  : "When your opponents import their matches, the ones against you come along. Type in your GEM ID to see how many."}
              </p>
            </>
          )}
        </div>
        {known ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MetricTile label="Record" value={recordOf(known)} />
            <MetricTile label="Events" value={known.events} />
            <MetricTile label="Opponents" value={known.opponents} />
            {since && <MetricTile label="Since" value={since} />}
          </div>
        ) : (
          <form onSubmit={ask} noValidate>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <label htmlFor="known-gem-id" className="text-fab-muted">
                Your GEM ID
              </label>
              <a
                href="https://gem.fabtcg.com/profile/player/"
                target="_blank"
                rel="noopener noreferrer"
                className={`${LINK} inline-flex items-center gap-1.5`}
              >
                It&apos;s on your GEM profile
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                ref={field}
                id="known-gem-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                autoFocus={changing}
                onFocus={(e) => e.target.select()}
                maxLength={200}
                placeholder="12345678"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                aria-invalid={!!problem}
                aria-describedby={problem ? "known-gem-id-problem" : undefined}
                className="min-h-11 w-full min-w-0 rounded-md border border-fab-border bg-fab-bg px-3 text-base tabular-nums text-fab-text focus:border-fab-gold focus:outline-none"
              />
              <button
                type="submit"
                disabled={looking}
                className="inline-flex min-h-11 min-w-26 shrink-0 items-center justify-center rounded-md border border-fab-border px-5 text-sm font-semibold text-fab-text transition-colors hover:border-fab-gold/45 hover:text-fab-gold disabled:opacity-60"
              >
                {looking ? "Looking…" : "Look up"}
              </button>
            </div>
            {problem && (
              <p id="known-gem-id-problem" role="alert" className="mt-2 text-sm text-fab-loss">
                {problem}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}

function HowMany({ matches, years }: KnownMatches) {
  const one = matches === 1;
  const ofYours = ` of your matches ${one ? "is" : "are"} here already`;
  const season = getWrappedSeason();
  const inPack = (season && years[season]) || 0;
  const which = one ? "It's" : inPack === 1 ? "1 of them is" : `${inPack === matches ? "All" : inPack} of them are`;
  return (
    <>
      <h2 className="text-balance text-lg font-bold text-fab-text sm:text-xl">
        <span className="sr-only">{matches + ofYours}</span>
        <span aria-hidden="true">
          <CountUp value={matches} className="text-2xl font-black tabular-nums text-fab-gold sm:text-3xl" />
          {ofYours}
        </span>
      </h2>
      <p className="mt-1 max-w-prose text-pretty text-sm leading-6 text-fab-muted">
        {one ? "An opponent brought it in." : "Your opponents brought them in."}
        {inPack > 0 && ` ${which} from ${season}, the year in your pack.`} Your own import adds all the others.
      </p>
    </>
  );
}
