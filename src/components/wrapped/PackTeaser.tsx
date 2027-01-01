"use client";
import { useEffect, useState, type ComponentProps } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { X } from "lucide-react";
import { getWrappedSeason, tooFewMatches } from "@/lib/wrapped";
import type { MatchRecord } from "@/types";
import css from "./case.module.css";
import { NewerMatchesHint } from "./NewerMatchesHint";
import { packFonts } from "./pack/fonts";
import type { SmallPack as Small } from "./pack/SmallPack";
import plates from "./plates.module.css";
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

const BUTTON = `${plates.plate} min-w-max flex-1 sm:flex-none`;
const GOLD = `${BUTTON} ${plates.gold}`;

/** The way to the pack of the year, in December and January only. On the home page the pack opens
 *  by itself once. A player whose matches are missing learns here what importing them gives. */
export function PackTeaser({
  matches,
  beforeImport,
  afterImport,
}: {
  matches: MatchRecord[];
  /** On the import page, for players without matches: needs no way there */
  beforeImport?: boolean;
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
    <section aria-label={`${year} Wrapped`} className={`${packFonts} ${css.case}`}>
      <div className="grid grid-cols-[6rem_1fr] gap-x-5 sm:min-h-[9.5rem] sm:grid-cols-[8rem_1fr_auto] sm:items-center sm:gap-x-8 sm:pr-6">
        <div aria-hidden="true" className="relative min-h-[10.5rem] self-stretch sm:min-h-0">
          {/* Sits in the case like in a pocket */}
          {contents ? <SmallPack contents={contents} opened={opened} /> : <StillPack />}
        </div>
        <div className={`min-w-0 py-5 sm:pr-0 ${afterImport ? "pr-4" : "pr-10"}`}>
          <h2 className={`${css.title} text-[1.4rem] sm:text-[1.75rem]`}>{title}</h2>
          <p className={`${css.text} mt-1.5`}>{text}</p>
          {contents && !afterImport && (
            <NewerMatchesHint
              matches={pack.yearMatches}
              className="mt-1.5 group-has-[[data-missing-events]]/home:hidden"
            />
          )}
        </div>
        <div
          className={`col-span-2 flex flex-wrap gap-2.5 px-4 pb-4 sm:col-span-1 sm:p-0 ${afterImport ? "" : "sm:pr-5"}`}
        >
          {!contents ? (
            !beforeImport && (
              <Link href="/import" className={GOLD}>
                Import matches
              </Link>
            )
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
              <Link href={`/wrapped?year=${year}`} className={BUTTON}>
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

      {!afterImport && (
        <button type="button" onClick={hide} aria-label="Hide this" title="Hide this" className={css.hide}>
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      )}
      {pack.window}
    </section>
  );
}
