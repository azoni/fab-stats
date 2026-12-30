"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, Share2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { logActivity } from "@/lib/activity-log";
import { copyImage, copyText, hasShareSheet, saveImage, shareImage, shareLink } from "@/lib/share-image";
import type { WrappedCard } from "@/lib/wrapped-cards";
import { toSharedFoil } from "@/lib/wrapped-link";
import type { Fonts } from "./canvas";
import { makeLink } from "./link";
import plates from "../plates.module.css";
import css from "./pack.module.css";
import { PLACES, type Place } from "./places";
import { canMakeFilm, makeFilm, makeLinkPicture, makePicture, type Shape } from "./share";
import type { PackView } from "./view";

/** Until the light of the last card has settled */
const CALM_MS = 1100;
/** Between two pictures, so the foil goes on moving */
const REST_MS = 400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What is ready to go out. Null: it couldn't be made. */
interface Made {
  /** Another drawing of the card needs all of it anew */
  edition: number;
  link?: string | null;
  linkPicture?: HTMLCanvasElement;
  pictures?: Partial<Record<Shape, Blob | null>>;
}

/** What is on its way. Null: it can't be made. */
interface Coming {
  link: Promise<string | null>;
  post: Promise<Blob | null>;
  /** Somebody waits for it now */
  hurry: () => void;
}

interface Note {
  /** "ready": it took so long that a phone wants another tap. "kept": saved, because this browser
   *  can't copy pictures. */
  what:
    | "link"
    | "no copy"
    | "ready"
    | "opened"
    | "copied"
    | "kept"
    | "saved"
    | "failed"
    | "filmed"
    | "film saved"
    | "no film";
  place?: Place;
}

/** The keys for pasting. None on a touch screen. */
const pasteKeys = () =>
  window.matchMedia("(hover: none)").matches ? null : [/Mac/.test(navigator.userAgent) ? "\u2318" : "Ctrl", "V"];

/** Sends the foil out. A player's own link shows it by itself in every chat and post: a phone hands
 *  the link to its apps, a computer copies it or opens a new post. Pictures and a video are there for
 *  the apps without links, and for guests, who have none. */
export function SharePanel({
  view,
  fonts,
  year,
  card,
  text,
  preview,
  edition,
  showWinRate,
  onShowWinRate,
}: {
  view: PackView;
  fonts: Fonts;
  year: string;
  card: WrappedCard;
  /** What goes along with it */
  text: string;
  /** Shows what a chat will show */
  preview: boolean;
  /** Counts the drawings of the card */
  edition: number;
  showWinRate: boolean;
  /** Done when the card is drawn anew */
  onShowWinRate: (show: boolean) => Promise<void>;
}) {
  const signedIn = !!useAuth().profile;
  const [sheet] = useState(hasShareSheet);
  const [keys] = useState(pasteKeys);
  const [films, setFilms] = useState(false);
  const [made, setMade] = useState<Made>({ edition: -1 });
  const [film, setFilm] = useState<{ blob: Blob; edition: number } | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [changing, setChanging] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const coming = useRef<Coming>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);

  const filming = percent !== null;
  const busy = filming || changing || waiting;
  // Never the old one for somebody who just took the win rate off it
  const { link, linkPicture, pictures }: Partial<Made> = !changing && made.edition === edition ? made : {};
  const { post, story } = pictures ?? {};
  const byLink = signedIn && link !== null;
  const showsPreview = preview && byLink;
  const filmed = film?.edition === edition;

  const name = (extension: string) => `fab-stats-${year}-wrapped.${extension}`;
  const words = {
    shareTitle: `My ${year} in Flesh and Blood`,
    shareText: link ? `${text} ${link}` : `${text}. Open yours: https://www.fabstats.net/wrapped`,
  };

  // All of it is made ahead: a phone only opens its share sheet right after a tap
  useEffect(() => {
    if (changing) return;
    let current = true;
    let hurry = () => {};
    const hurried = new Promise<void>((resolve) => {
      hurry = resolve;
    });
    const pause = (ms: number) => Promise.race([wait(ms), hurried]);
    const calm = pause(CALM_MS);
    const add = (more: Partial<Made>) => {
      if (current) setMade((all) => ({ ...(all.edition === edition ? all : { edition }), ...more }));
    };
    async function giveLink() {
      await calm;
      if (!current || !signedIn) return null;
      const foil = toSharedFoil(year, card);
      const picture = await makeLinkPicture(view, foil, fonts);
      add({ linkPicture: picture });
      // A single hitch on the way isn't worth giving up
      return makeLink(foil, picture).catch(() => makeLink(foil, picture));
    }
    async function draw(shape: Shape, after: Promise<unknown>) {
      await after;
      // Nobody who has a link is waiting for a picture
      await (signedIn ? wait : pause)(REST_MS);
      return current ? makePicture(view, shape, fonts) : null;
    }
    const link = giveLink().catch(() => null);
    const post = draw("post", calm).catch(() => null);
    const story = sheet ? draw("story", post).catch(() => null) : undefined;
    if (signedIn) link.then((link) => add({ link }));
    Promise.all([post, story]).then(([post, story]) => add({ pictures: { post, story } }));
    coming.current = { link, post, hurry };
    return () => {
      current = false;
    };
  }, [view, fonts, year, card, edition, signedIn, sheet, changing]);

  useEffect(() => {
    if (linkPicture) thumb.current?.replaceChildren(linkPicture);
  }, [linkPicture, showsPreview]);

  useEffect(() => {
    let current = true;
    canMakeFilm(view).then((can) => {
      if (current) setFilms(can);
    });
    return () => {
      current = false;
      stop.current?.abort();
    };
  }, [view]);

  async function chooseWinRate(show: boolean) {
    if (busy) return;
    setNote(null);
    setChanging(true);
    try {
      await onShowWinRate(show);
    } finally {
      setChanging(false);
    }
  }

  /** For whoever is faster than the link or the picture */
  function soon<T>(which: (all: Coming) => Promise<T>): Promise<T> {
    const all = coming.current!;
    setWaiting(true);
    all.hurry();
    return which(all).finally(() => setWaiting(false));
  }

  async function copyLink(place?: Place) {
    logActivity("wrapped_share", year);
    const url = link ?? soon((all) => all.link);
    const copied = await copyText(url);
    // Without a link, the panel says so by itself
    if (await url) setNote({ what: copied ? "link" : "no copy", place });
  }

  async function copyPicture() {
    logActivity("wrapped_share", year);
    const picture = post ?? soon((all) => all.post);
    if (await copyImage(picture)) return setNote({ what: "copied" });
    setNote({ what: saveImage(await picture, name("png")) ? "kept" : "failed" });
  }

  /** The large button of a phone */
  async function shareFoil() {
    logActivity("wrapped_share", year);
    setNote(null);
    if (byLink) {
      const url = link ?? (await soon((all) => all.link));
      if (!url || (await shareLink({ title: words.shareTitle, text, url }))) return;
      if (link) return copyLink();
    } else {
      const picture = post ?? (await soon((all) => all.post));
      if (picture && (await shareImage(picture, { ...words, fileName: name("png") }))) return;
      if (post || !picture) return savePicture(picture);
    }
    setNote({ what: "ready" });
  }

  function savePicture(blob: Blob | null = post ?? null) {
    logActivity("wrapped_share", year);
    setNote({ what: saveImage(blob, name("png")) ? "saved" : "failed" });
  }

  async function sharePicture(blob: Blob | null | undefined) {
    logActivity("wrapped_share", year);
    if (!blob || !(await shareImage(blob, { ...words, fileName: name("png") }))) savePicture(blob);
  }

  async function handOverFilm(blob: Blob) {
    logActivity("wrapped_share", year);
    if (sheet && (await shareImage(blob, { ...words, fileName: name("mp4") }))) return;
    saveImage(blob, name("mp4"));
    setNote({ what: "film saved" });
  }

  async function startFilm() {
    if (film && filmed) return handOverFilm(film.blob);
    const abort = new AbortController();
    stop.current = abort;
    setNote(null);
    setPercent(0);
    try {
      const blob = await makeFilm(view, "story", fonts, setPercent, abort.signal);
      setFilm({ blob, edition });
      // A phone wants a new tap before it opens its share sheet
      if (sheet) setNote({ what: "filmed" });
      else await handOverFilm(blob);
    } catch {
      if (!abort.signal.aborted) setNote({ what: "no film" });
    }
    setPercent(null);
  }

  const signIn = (
    <>
      <Link href="/login" className={css.inText}>
        Sign in
      </Link>{" "}
      and your foil gets a link of its own.
    </>
  );

  /** What happened, and what to do next */
  function news(): [happened: string | null, next?: ReactNode] {
    if (filming) return ["Making your video", !sheet && "The pack opens once more for it."];
    const paste = (where: string) =>
      keys ? (
        <>
          Press{" "}
          <span className={css.keys}>
            <kbd>{keys[0]}</kbd> + <kbd>{keys[1]}</kbd>
          </span>{" "}
          {where}.
        </>
      ) : (
        `Paste it ${where}.`
      );
    switch (note?.what) {
      case "link":
        return ["Link copied", paste(`in any ${note.place ? `${note.place.name} channel` : "chat or post"}`)];
      case "ready":
        return ["It's ready. Tap once more"];
      case "no copy":
        return ["Copying didn't work", <span key="link">Here is your link: {link}</span>];
      case "opened":
        return [`${note.place?.name} is open`, "Your foil is in the post already."];
      case "copied":
        return ["Picture copied", paste("in any chat or post")];
      case "kept":
        return ["This browser can't copy pictures", "Upload it from your downloads."];
      case "saved":
        return ["Picture saved", !sheet && "Upload it from your downloads."];
      case "failed":
        return ["The picture couldn't be made", !sheet && "Please try again."];
      case "filmed":
        return ["Your video is ready"];
      case "film saved":
        return ["Video saved", !sheet && "Upload it from your downloads."];
      case "no film":
        return ["The video couldn't be made", !sheet && "The picture works on this device."];
    }
    if (signedIn && link === null) return ["The link couldn't be made", !sheet && "The picture works everywhere."];
    if (!signedIn) return [null, !sheet && signIn];
    return [null, !sheet && "Wherever you post it, your foil shows by itself."];
  }
  const [happened, next] = news();
  const good = note && !["no copy", "kept", "failed", "no film"].includes(note.what);

  const status = (
    <div role="status" className={`${css.note} ${sheet ? "" : css.steps}`}>
      <p>
        {happened && (
          <strong>
            {good && <Check aria-hidden="true" />}
            {happened}
          </strong>
        )}
        {next}
      </p>
    </div>
  );

  const options = (
    <div className={css.options}>
      <label className={css.check}>
        <input
          type="checkbox"
          checked={showWinRate}
          aria-disabled={busy}
          onChange={(e) => chooseWinRate(e.target.checked)}
        />
        Show win rate
      </label>
      {sheet
        ? status
        : link && (
            <a href={link} target="_blank" rel="noopener" className={css.inText}>
              See what others see
            </a>
          )}
    </div>
  );

  const small = `${plates.plate} ${css.small}`;
  const filmButton = films && (
    <button
      type="button"
      onClick={startFilm}
      disabled={busy || !pictures}
      style={{ "--done": `${percent ?? 0}%` } as React.CSSProperties}
      className={`${small} ${sheet && filmed ? plates.gold : ""}`}
    >
      <span className="tabular-nums">
        {filming ? `Making it, ${percent}%` : !sheet ? "Save video" : filmed ? "Share video" : "Video"}
      </span>
    </button>
  );
  const main = {
    type: "button" as const,
    disabled: filming || changing,
    "aria-disabled": waiting,
    "aria-busy": waiting,
  };
  const large = `${plates.plate} ${css.send}`;

  if (sheet)
    return (
      <div className={css.share}>
        <button
          {...main}
          onClick={waiting ? undefined : shareFoil}
          className={`${large} ${filmed && !waiting ? "" : plates.gold}`}
        >
          <Share2 className="h-5 w-5" />
          <span>{waiting ? "One moment" : "Share my foil"}</span>
        </button>
        <p className={signedIn ? css.or : css.instead}>{signedIn ? "Or for Instagram and TikTok" : signIn}</p>
        <div className={css.row3}>
          <button type="button" onClick={() => sharePicture(post)} disabled={busy || !pictures} className={small}>
            <span>Picture</span>
          </button>
          <button type="button" onClick={() => sharePicture(story)} disabled={busy || !pictures} className={small}>
            <span>Story</span>
          </button>
          {filmButton}
        </div>
        {options}
      </div>
    );

  return (
    <div className={css.share}>
      {showsPreview && (
        <>
          <div ref={thumb} aria-hidden="true" className={css.thumb} />
          {options}
        </>
      )}
      <button
        {...main}
        onClick={waiting ? undefined : () => (byLink ? copyLink() : copyPicture())}
        className={`${large} ${plates.gold}`}
      >
        <span>{waiting ? "One moment" : byLink ? "Copy my link" : "Copy my foil"}</span>
      </button>
      {byLink && (
        <div className={css.places}>
          {PLACES.map((place) => {
            const inside = (
              <>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={place.logo} />
                </svg>
                <span>{place.name}</span>
              </>
            );
            const className = `${plates.plate} ${css.place}`;
            return place.post && link && !busy ? (
              <a
                key={place.name}
                href={place.post(text, link)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Post it on ${place.name}`}
                onClick={() => {
                  logActivity("wrapped_share", year);
                  setNote({ what: "opened", place });
                }}
                className={className}
              >
                {inside}
              </a>
            ) : (
              <button
                key={place.name}
                type="button"
                aria-label={place.post ? `Post it on ${place.name}` : `Copy my link for ${place.name}`}
                onClick={() => copyLink(place)}
                disabled={!link || busy}
                className={className}
              >
                {inside}
              </button>
            );
          })}
        </div>
      )}
      {status}
      <div className={css.row3}>
        {byLink && (
          <button type="button" onClick={copyPicture} disabled={busy || !pictures} className={small}>
            <span>Copy picture</span>
          </button>
        )}
        <button type="button" onClick={() => savePicture()} disabled={busy || !pictures} className={small}>
          <span>Save picture</span>
        </button>
        {filmButton}
      </div>
      {!showsPreview && options}
    </div>
  );
}
