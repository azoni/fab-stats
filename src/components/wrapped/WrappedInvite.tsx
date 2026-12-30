"use client";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { tooFewMatches } from "@/lib/wrapped";
import { EXAMPLE_NAME, EXAMPLE_YEAR } from "@/lib/wrapped-example";
import css from "./case.module.css";
import { LazyPack, preparePack } from "./LazyPack";
import { packFonts } from "./pack/fonts";
import { Packing } from "./Packing";
import { PACK_AND_FOIL_PICTURE } from "./pictures";
import plates from "./plates.module.css";

const BUTTON = `${plates.plate} min-w-max flex-1 sm:flex-none`;

/** The address knows whether the example is open. So a link can lead straight to it, "back" closes
 *  it, and a tap counts before the page's code is there: the browser shows the part of the page with
 *  this name by itself. */
const EXAMPLE = "example";

function subscribe(tell: () => void) {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
}
const isExample = () => window.location.hash === `#${EXAMPLE}`;
const never = () => false;

/** Only the browser's own steps announce themselves. */
const announce = () => window.dispatchEvent(new HashChangeEvent("hashchange"));

function openExample() {
  window.history.pushState(null, "", `#${EXAMPLE}`);
  announce();
}
function closeExample() {
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", pathname + search);
  announce();
}

const savesData = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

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
  const { loading } = useAuth();
  const example = useSyncExternalStore(subscribe, isExample, never);
  const contents = useMemo(
    () => ({
      year: year ?? EXAMPLE_YEAR.dateRange.first.slice(0, 4),
      stats: EXAMPLE_YEAR,
      playerName: EXAMPLE_NAME,
    }),
    [year],
  );
  const prepare = useCallback(() => {
    // If it doesn't work now, it's loaded when it's opened
    if (!savesData()) preparePack(contents, true).catch(() => {});
  }, [contents]);

  // Next.js puts the address of the page back when it starts. The browser still knows about the tap.
  useEffect(() => {
    if (isExample() || !document.querySelector(`#${EXAMPLE}:target`)) return;
    window.history.replaceState(window.history.state, "", `#${EXAMPLE}`);
    announce();
  }, []);

  // Most people who come to this page want to see one, so it's ready when they tap
  useEffect(() => {
    if (!asPage || loading) return;
    if (document.readyState === "complete") return prepare();
    window.addEventListener("load", prepare, { once: true });
    return () => window.removeEventListener("load", prepare);
  }, [asPage, loading, prepare]);

  const toExample = {
    href: `#${EXAMPLE}`,
    onPointerEnter: prepare,
    onFocus: prepare,
    onClick: (e: React.MouseEvent) => {
      if (loading || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openExample();
    },
  };
  const href = signedIn ? "/import" : "/login";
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
              : "Your matches from GEM become up to eight cards about you: your record, main hero, best streak, rival and more."}{" "}
            On top comes a cold foil with your name on it, made for sharing.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5 sm:gap-3">
            <Link href={href} className={`${BUTTON} ${plates.gold}`}>
              {played > 0 ? "Import matches" : `Get my ${year ? `${year} ` : ""}pack`}
            </Link>
            <a {...toExample} className={BUTTON}>
              Open an example
            </a>
          </div>
          <ol className={`${css.steps} mt-6 list-decimal pl-[1.2em]`}>
            <li>{signedIn ? "Open the import page." : "Create a free account."}</li>
            <li>Import your GEM history, on a computer or a phone.</li>
            <li>Tear your pack open and post the foil.</li>
          </ol>
        </div>

        {/* Opens the example like the button does, for everybody who taps the pack. On phones it comes first. */}
        <a
          {...toExample}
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
      {loading ? (
        <Packing
          id={EXAMPLE}
          className="hidden target:flex"
          out={
            <a href="#" aria-label="Close">
              <X className="h-6 w-6" />
            </a>
          }
        />
      ) : (
        example && <LazyPack {...contents} example={{ href }} onClose={closeExample} />
      )}
    </section>
  );
}
