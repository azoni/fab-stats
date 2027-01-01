"use client";
import Link from "next/link";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { tooFewMatches } from "@/lib/wrapped";
import css from "./case.module.css";
import { packFonts } from "./pack/fonts";
import { PACK_AND_FOIL_PICTURE } from "./pictures";
import plates from "./plates.module.css";
import { useExample } from "./useExample";

export const BUTTON = `${plates.plate} min-w-max flex-1 sm:flex-none`;

/** How to get a pack */
export function Steps({ signedIn }: { signedIn: boolean }) {
  return (
    <ol className={`${css.steps} mt-6 list-decimal pl-[1.2em]`}>
      <li>{signedIn ? "Open the import page." : "Create a free account."}</li>
      <li>Import your GEM history, on a computer or a phone.</li>
      <li>Tear your pack open and share the foil.</li>
    </ol>
  );
}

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
  const href = signedIn ? "/import" : "/login?sign-up";
  const example = useExample(year, href, asPage);
  const Title = asPage ? "h1" : "h2";
  return (
    <section
      className={`${packFonts} ${css.case} [--glow:26rem_24rem_at_50%_11rem] md:[--glow:38rem_30rem_at_78%_50%]`}
    >
      <div className="flex flex-col items-center md:flex-row md:justify-between md:gap-6">
        <div className="max-w-xl p-5 pt-3 sm:p-8 sm:pt-4 md:py-10 md:pl-11 md:pr-0">
          <Title
            className={`${css.title} ${asPage ? "text-[2.1rem] sm:text-[3.1rem]" : "text-[1.8rem] sm:text-[2.4rem]"}`}
          >
            {played > 0
              ? `Your ${year} pack is waiting`
              : `Your ${year ?? "year"} in Flesh and Blood, in a booster pack`}
          </Title>
          <p className={`${css.text} mt-4`}>
            {played > 0 && year
              ? tooFewMatches(played, year)
              : "Your matches from GEM become up to nine cards about you: your record, main hero, best streak, biggest result and more."}{" "}
            On top comes a cold foil with your name on it, made for sharing.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5 sm:gap-3">
            <Link href={href} className={`${BUTTON} ${plates.gold}`}>
              {played > 0 ? "Import matches" : `Get my ${year ? `${year} ` : ""}pack`}
            </Link>
            <a {...example.link} className={BUTTON}>
              Open an example
            </a>
          </div>
          <Steps signedIn={signedIn} />
        </div>

        {/* Opens the example like the button does, for everybody who taps the pack. On phones it comes first. */}
        <a
          {...example.link}
          tabIndex={-1}
          aria-hidden="true"
          className="order-first block w-full max-w-[18.5rem] shrink-0 px-3 pt-4 transition-transform duration-300 hover:scale-[1.02] md:order-none md:w-[42%] md:max-w-[25rem] md:py-5 md:pl-0 md:pr-4"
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
        </a>
      </div>
      {example.window}
    </section>
  );
}
