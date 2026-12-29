"use client";
import { useEffect, useState, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { X } from "lucide-react";
import { getWrappedSeason, tooFewMatches } from "@/lib/wrapped";
import type { MatchRecord } from "@/types";
import { NewerMatchesHint } from "./NewerMatchesHint";
import type { SmallPack as Small } from "./pack/SmallPack";
import { StillPack } from "./StillPack";
import { useYearPack } from "./useYearPack";

// If its code doesn't arrive, the page mustn't go down with it
const SmallPack = dynamic<ComponentProps<typeof Small>>(
  () =>
    import("./pack/SmallPack").then(
      (m) => m.SmallPack,
      () => StillPack,
    ),
  { ssr: false },
);

const HIDDEN_KEY = "fab-wrapped-hidden";
const hiddenYear = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null;
  }
};

const BUTTON =
  "inline-flex min-h-[44px] flex-1 items-center justify-center whitespace-nowrap rounded-md px-4 text-sm font-semibold transition-colors sm:flex-none";
const GOLD = `${BUTTON} bg-fab-gold text-fab-bg hover:bg-fab-gold-light`;

/** The way to the pack of the year, in December and January only. On the home page the pack opens
 *  by itself once. A player whose matches are missing learns here what importing them gives. */
export function PackTeaser({
  matches,
  afterImport,
}: {
  matches: MatchRecord[];
  /** Below the result of an import: only a pack that's ready, and no way to hide it */
  afterImport?: boolean;
}) {
  const [year] = useState(() => getWrappedSeason());
  const [hidden, setHidden] = useState(() => hiddenYear() === year);
  const pack = useYearPack(matches, year, afterImport ? undefined : "once");
  const { contents, played, opened, prepare } = pack;

  // After an import, the pack is what people tap next
  const soon = !!afterImport && !opened;
  useEffect(() => {
    if (soon) prepare();
  }, [soon, prepare]);

  if (!year || (afterImport ? !contents : hidden)) return pack.window;

  function hide() {
    setHidden(true);
    try {
      localStorage.setItem(HIDDEN_KEY, year!);
    } catch {
      // Then it's back at the next visit
    }
  }

  const hero = contents?.stats.mostPlayedHero?.name;
  const [title, text] = !contents
    ? [
        `Your ${year} pack is waiting`,
        played === 0
          ? `Import your matches from ${year}, and your year comes as a booster pack: cards about you, and a cold foil to share.`
          : tooFewMatches(played, year),
      ]
    : opened
      ? [
          `Your ${year} pack`,
          `${contents.stats.totalMatches.toLocaleString("en-US")} matches${hero ? `, most often with ${hero}` : ""}.`,
        ]
      : [
          afterImport ? `Your ${year} pack is ready` : `Your ${year} pack is still sealed`,
          "Your whole year is in it. The last card is a cold foil, made for sharing.",
        ];

  return (
    <section
      aria-label={`${year} Wrapped`}
      className="relative overflow-hidden rounded-lg border border-fab-gold/35 bg-fab-gold/[0.07]"
    >
      <div className="flex gap-5 pr-4 sm:gap-7 sm:pr-5">
        <div aria-hidden="true" className="relative w-24 shrink-0 sm:w-28">
          {/* Sits in the card like in a pocket */}
          {contents ? <SmallPack contents={contents} opened={opened} /> : <StillPack />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 py-4 sm:min-h-[7.5rem] sm:flex-row sm:items-center sm:gap-5">
          <div className={`min-w-0 flex-1 ${afterImport ? "" : "pr-7 sm:pr-0"}`}>
            <h2 className="text-lg font-bold leading-snug tracking-tight text-fab-text">{title}</h2>
            <p className="mt-0.5 text-sm text-fab-muted">{text}</p>
            {contents && !afterImport && <NewerMatchesHint matches={pack.yearMatches} className="mt-1" />}
          </div>
          <div className={`flex flex-wrap gap-2 ${afterImport ? "" : "sm:pr-7"}`}>
            {!contents ? (
              <Link href="/import" className={GOLD}>
                Import matches
              </Link>
            ) : opened ? (
              <>
                <button
                  type="button"
                  onPointerEnter={prepare}
                  onFocus={prepare}
                  onClick={() => pack.show("year")}
                  className={GOLD}
                >
                  Share my foil
                </button>
                <Link
                  href={`/wrapped?year=${year}`}
                  className={`${BUTTON} border border-fab-gold/40 text-fab-gold hover:bg-fab-gold/10`}
                >
                  See my year
                </Link>
              </>
            ) : (
              <button
                type="button"
                onPointerEnter={prepare}
                onFocus={prepare}
                onClick={() => pack.show()}
                className={GOLD}
              >
                Open my pack
              </button>
            )}
          </div>
        </div>
      </div>

      {!afterImport && (
        <button
          type="button"
          onClick={hide}
          aria-label="Hide this"
          title="Hide this"
          className="absolute right-1.5 top-1.5 rounded-md p-2 text-fab-dim transition-colors hover:text-fab-text"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {pack.window}
    </section>
  );
}
