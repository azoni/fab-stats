"use client";
import { useState } from "react";
import Link from "next/link";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { tooFewMatches } from "@/lib/wrapped";
import { EXAMPLE_NAME, EXAMPLE_YEAR } from "@/lib/wrapped-example";
import { LazyPack } from "./LazyPack";
import { PACK_AND_FOIL_PICTURE } from "./pictures";

const BUTTON =
  "inline-flex min-h-[48px] flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3 text-[0.95rem] font-bold transition-colors sm:flex-none sm:px-5 sm:text-base";

/** What the pack of the year is and how to get one, for people without enough matches here. They
 *  can open one with made-up numbers. */
export function WrappedInvite({
  year,
  signedIn,
  asPage,
  played = 0,
}: {
  /** Null outside December and January: then it's about any year */
  year: string | null;
  signedIn: boolean;
  asPage?: boolean;
  /** Matches from the year that are already here */
  played?: number;
}) {
  const [example, setExample] = useState(false);
  const href = signedIn ? "/import" : "/login";
  const Title = asPage ? "h1" : "h2";
  return (
    <section className="overflow-hidden rounded-xl border border-fab-gold/30 bg-fab-surface/95">
      <div className="flex flex-col items-center md:flex-row md:justify-between md:gap-6">
        <div className="max-w-xl p-5 pt-3 sm:p-8 sm:pt-4 md:pt-8">
          <Title
            className={`text-balance font-black leading-[1.12] tracking-tight text-fab-text ${asPage ? "text-3xl sm:text-[2.6rem]" : "text-2xl sm:text-3xl"}`}
          >
            {played > 0
              ? `Your ${year} pack is waiting`
              : `Your ${year ?? "year"} in Flesh and Blood, in a booster pack`}
          </Title>
          <p className="mt-3 text-base leading-7 text-fab-muted">
            {played > 0 && year
              ? tooFewMatches(played, year)
              : "Your matches from GEM become up to eight cards about you: your record, main hero, best streak, rival and more."}{" "}
            On top comes a cold foil with your name on it, made for sharing.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 sm:gap-3">
            <Link href={href} className={`${BUTTON} bg-fab-gold text-fab-bg hover:bg-fab-gold-light`}>
              {played > 0 ? "Import matches" : `Get my ${year ? `${year} ` : ""}pack`}
            </Link>
            <button
              type="button"
              onClick={() => setExample(true)}
              className={`${BUTTON} border border-fab-gold/45 text-fab-gold hover:bg-fab-gold/10`}
            >
              Open an example
            </button>
          </div>
          <ol className="mt-5 list-inside list-decimal space-y-1 text-sm leading-6 text-fab-muted marker:font-bold marker:text-fab-gold">
            <li>{signedIn ? "Open the import page." : "Create a free account."}</li>
            <li>Import your GEM history, on a computer or a phone.</li>
            <li>Tear your pack open and post the foil.</li>
          </ol>
        </div>

        {/* Opens the example like the button does, for everybody who taps the pack. On phones it comes first. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setExample(true)}
          className="order-first w-full max-w-[18.5rem] shrink-0 cursor-pointer px-3 pt-4 transition-transform duration-300 hover:scale-[1.02] md:order-none md:w-[42%] md:max-w-[25rem] md:py-5 md:pl-0 md:pr-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={buildOptimizedImageUrl(PACK_AND_FOIL_PICTURE.src, 960, 82)}
            alt=""
            width={PACK_AND_FOIL_PICTURE.width}
            height={PACK_AND_FOIL_PICTURE.height}
            loading={asPage ? "eager" : "lazy"}
            className="h-auto w-full"
          />
        </button>
      </div>
      {example && (
        <LazyPack
          year={year ?? EXAMPLE_YEAR.dateRange.first.slice(0, 4)}
          stats={EXAMPLE_YEAR}
          playerName={EXAMPLE_NAME}
          example={{ href }}
          onClose={() => setExample(false)}
        />
      )}
    </section>
  );
}
