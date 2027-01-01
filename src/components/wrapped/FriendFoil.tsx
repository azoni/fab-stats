"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { describeCard } from "@/lib/wrapped-cards";
import { toYearCard, usernameOf, type SharedLink } from "@/lib/wrapped-link";
import css from "./case.module.css";
import foilCss from "./friend-foil.module.css";
import { packFonts } from "./pack/fonts";
import { removeLinks, reportVisit } from "./pack/link";
import plates from "./plates.module.css";
import { useExample } from "./useExample";
import { BUTTON, Steps } from "./WrappedInvite";

/** Until it's there, and if it doesn't come at all, the picture of the link lies in its place. */
const LiveFoil = dynamic(
  () =>
    import("./pack/LiveFoil").then(
      (m) => m.LiveFoil,
      () => () => null,
    ),
  { ssr: false },
);

/** For the player whose foil it is */
function OwnLink() {
  const [done, setDone] = useState<"copied" | "down" | "failed" | null>(null);

  async function copy() {
    const { origin, pathname } = window.location;
    await navigator.clipboard.writeText(origin + pathname).then(
      () => setDone("copied"),
      () => setDone("failed"),
    );
  }
  async function takeDown() {
    setDone((await removeLinks().catch(() => false)) ? "down" : "failed");
  }

  return (
    <>
      <p role="status" className={`${css.text} mt-4`}>
        {done === "copied"
          ? "Link copied. Paste it in any chat or post."
          : done === "down"
            ? "Your links are down. Chats can show the picture for a while longer."
            : done === "failed"
              ? "That didn't work. Please try again."
              : "This is what people see who open your link."}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
        <button type="button" onClick={copy} disabled={done === "down"} className={`${BUTTON} ${plates.gold}`}>
          <span>Copy my link</span>
        </button>
        <Link href="/wrapped" className={BUTTON}>
          Open my pack
        </Link>
        <button type="button" onClick={takeDown} disabled={done === "down"} className={plates.link}>
          Take my links down
        </button>
      </div>
    </>
  );
}

/** Somebody's foil, for the people they sent their link to: it turns in the light, and beside it
 *  stands how to get one. */
export function FriendFoil({
  id,
  link,
  season,
}: {
  id: string;
  /** Until it's known, only the picture is there: it comes with the page. */
  link?: SharedLink;
  season: string | null;
}) {
  const { user, profile, isGuest, loading } = useAuth();
  const here = !!user || isGuest;
  const own = profile?.username.toLowerCase() === usernameOf(id);
  const example = useExample(season, here ? "/import" : "/login?sign-up");
  const pack = `${season ? `${season} ` : ""}pack`;

  // Only once it's clear who is here: the player's own look at it doesn't count
  const visited = !!link && !loading && !own;
  useEffect(() => {
    if (visited) reportVisit();
  }, [visited]);

  return (
    <section
      className={`${packFonts} ${css.case} [--glow:26rem_24rem_at_50%_11rem] md:[--glow:38rem_30rem_at_74%_50%]`}
    >
      <div className="flex flex-col items-center md:flex-row md:justify-between">
        <div className="relative w-full max-w-xl p-5 pt-1 sm:p-8 sm:pt-2 md:w-1/2 md:py-10 md:pl-11 md:pr-0">
          {/* og-rewrite-wrapped.ts writes the words with `data-awaits` into the page, so they are there
              before its code. React lets them stand and comes to the same ones. */}
          <h1
            data-awaits="title"
            suppressHydrationWarning
            className={`${css.title} text-[1.9rem] sm:text-[2.9rem] ${link ? "" : "invisible"}`}
          >
            {link?.title ?? "A year in Flesh and Blood"}
          </h1>
          {link && own ? (
            <OwnLink />
          ) : (
            <>
              <p
                data-awaits="invitation"
                suppressHydrationWarning
                className={`${css.text} mt-3 sm:mt-4 ${link ? "" : "invisible"}`}
              >
                {link?.invitation ?? "This cold foil was the last card in a booster pack. What's in yours?"}
              </p>
              <div className={loading ? foilCss.forNewcomers : undefined}>
                <div className="mt-5 flex flex-wrap gap-2.5 sm:mt-6 sm:gap-3">
                  <Link href={here ? "/wrapped" : "/login?sign-up"} className={`${BUTTON} ${plates.gold}`}>
                    {here ? `Open my ${pack}` : `Get my ${pack}`}
                  </Link>
                  <a {...example.link} className={BUTTON}>
                    Open an example
                  </a>
                </div>
                {!here && <Steps signedIn={false} />}
              </div>
            </>
          )}
        </div>
        <div
          role="img"
          aria-label={link ? describeCard(toYearCard(link.foil)) : "A foil card"}
          style={link && ({ "--shared-foil": `url("${link.picture}")` } as React.CSSProperties)}
          className={`${foilCss.foil} order-first md:order-none`}
        >
          {link && <LiveFoil foil={link.foil} />}
        </div>
      </div>
      {example.window}
    </section>
  );
}
