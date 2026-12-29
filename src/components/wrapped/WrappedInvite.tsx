"use client";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { tooFewMatches } from "@/lib/wrapped";
import { EXAMPLE_NAME, EXAMPLE_YEAR } from "@/lib/wrapped-example";
import { LazyPack, preparePack } from "./LazyPack";
import { Packing } from "./Packing";
import { PACK_AND_FOIL_PICTURE } from "./pictures";

const BUTTON =
  "inline-flex min-h-[48px] flex-1 items-center justify-center whitespace-nowrap rounded-lg px-3 text-[0.95rem] font-bold transition-colors sm:flex-none sm:px-5 sm:text-base";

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
            <a {...toExample} className={`${BUTTON} border border-fab-gold/45 text-fab-gold hover:bg-fab-gold/10`}>
              Open an example
            </a>
          </div>
          <ol className="mt-5 list-inside list-decimal space-y-1 text-sm leading-6 text-fab-muted marker:font-bold marker:text-fab-gold">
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
