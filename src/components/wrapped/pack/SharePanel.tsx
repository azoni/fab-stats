"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Film, Share2 } from "lucide-react";
import { logActivity } from "@/lib/activity-log";
import { canShareImages, copyImage, saveImage, shareImage } from "@/lib/share-image";
import type { Fonts } from "./canvas";
import plates from "../plates.module.css";
import css from "./pack.module.css";
import { PLACES, type Place } from "./places";
import { canMakeFilm, makeFilm, makePicture, SHAPES, type Picture, type Shape } from "./share";
import type { PackView } from "./view";

/** Until the light of the last card has settled */
const CALM_MS = 1100;

const LABELS: Record<Shape, string> = { post: "Post", story: "Story" };

interface Note {
  /** "kept": saved, because this browser can't copy pictures */
  what: "copied" | "kept" | "saved" | "failed" | "filmed" | "film saved" | "no film";
  /** Where the player wants to paste it */
  place?: Place;
}

/** The keys for pasting. None on a touch screen. */
const pasteKeys = () =>
  window.matchMedia("(hover: none)").matches ? null : [/Mac/.test(navigator.userAgent) ? "\u2318" : "Ctrl", "V"];

/** The year card as a picture or a film, for wherever the player posts. A phone hands it to its
 *  apps. A computer copies it for the places where pasting works, and saves it for the others. */
export function SharePanel({
  view,
  fonts,
  year,
  text,
  preview,
  edition,
  showWinRate,
  onShowWinRate,
}: {
  view: PackView;
  fonts: Fonts;
  year: string;
  /** What goes along with it */
  text: string;
  /** Shows the picture before it's shared */
  preview: boolean;
  /** Another drawing of the card needs another picture */
  edition: number;
  showWinRate: boolean;
  /** Done when the card is drawn anew */
  onShowWinRate: (show: boolean) => Promise<void>;
}) {
  const [shape, setShape] = useState<Shape>("post");
  const [picture, setPicture] = useState<{ made: Picture | null; of: string } | null>(null);
  const [films, setFilms] = useState(false);
  const [film, setFilm] = useState<{ blob: Blob; of: string } | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [changing, setChanging] = useState(false);
  const [sheet] = useState(canShareImages);
  const [keys] = useState(pasteKeys);
  const thumb = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);

  const what = `${shape} ${edition}`;
  const filming = percent !== null;
  // Never the old picture for somebody who just took the win rate off it
  const drawing = changing || picture?.of !== what;
  const blob = picture?.made?.blob ?? null;
  const name = (extension: string) => `fab-stats-${year}-wrapped.${extension}`;
  const words = { shareTitle: `${year} Wrapped`, shareText: text };

  // Made ahead of the tap: a phone only opens its share sheet right after one
  useEffect(() => {
    if (filming || changing) return;
    let current = true;
    const timer = setTimeout(async () => {
      const made = await makePicture(view, shape, fonts).catch(() => null);
      if (current) setPicture({ made, of: what });
    }, CALM_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [view, fonts, shape, what, filming, changing]);

  useEffect(() => {
    if (picture?.made) thumb.current?.replaceChildren(picture.made.canvas);
  }, [picture, preview]);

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

  function chooseShape(id: Shape) {
    setNote(null);
    setShape(id);
  }

  async function chooseWinRate(show: boolean) {
    if (filming || changing) return;
    setNote(null);
    setChanging(true);
    try {
      await onShowWinRate(show);
    } finally {
      setChanging(false);
    }
  }

  async function copyPicture(place?: Place) {
    logActivity("wrapped_share", year);
    if (blob && (await copyImage(blob))) return setNote({ what: "copied", place });
    setNote({ what: saveImage(blob, name("png")) ? "kept" : "failed", place });
  }

  async function sharePicture() {
    logActivity("wrapped_share", year);
    if (!blob || !(await shareImage(blob, { ...words, fileName: name("png") }))) await copyPicture();
  }

  function savePicture() {
    logActivity("wrapped_share", year);
    setNote({ what: saveImage(blob, name("png")) ? "saved" : "failed" });
  }

  async function handOverFilm(made: Blob) {
    logActivity("wrapped_share", year);
    if (sheet && (await shareImage(made, { ...words, fileName: name("mp4") }))) return;
    saveImage(made, name("mp4"));
    setNote({ what: "film saved" });
  }

  async function startFilm() {
    if (film?.of === what) return handOverFilm(film.blob);
    const abort = new AbortController();
    stop.current = abort;
    setNote(null);
    setPercent(0);
    try {
      const made = await makeFilm(view, shape, fonts, setPercent, abort.signal);
      setFilm({ blob: made, of: what });
      // A phone wants a new tap before it opens its share sheet
      if (sheet) setNote({ what: "filmed" });
      else await handOverFilm(made);
    } catch {
      if (!abort.signal.aborted) setNote({ what: "no film" });
    }
    setPercent(null);
  }

  const place = note?.place;
  const ready = film?.of === what;

  /** What happened, and what to do next */
  function news(): [happened: string | null, next?: ReactNode] {
    if (filming) return ["Making your video", !sheet && "The pack opens once more for it."];
    switch (note?.what) {
      case "copied": {
        const where = place?.where ?? "in any chat or post";
        if (!keys) return ["Picture copied", `Paste it ${where}.`];
        return [
          "Picture copied",
          <>
            Press{" "}
            <span className={css.keys}>
              <kbd>{keys[0]}</kbd> + <kbd>{keys[1]}</kbd>
            </span>{" "}
            {where}.
          </>,
        ];
      }
      case "kept":
        return ["This browser can't copy pictures", "Upload it from your downloads."];
      case "saved":
        return ["Picture saved", "It's in your downloads. Upload it anywhere."];
      case "failed":
        return ["The picture couldn't be made", "Please try again."];
      case "filmed":
        return ["Your video is ready"];
      case "film saved":
        return ["Video saved", "Drag it from your downloads into any chat or post."];
      case "no film":
        return ["The video couldn't be made", "The picture works on this device."];
      default:
        return [
          null,
          sheet
            ? "Straight to Discord, Instagram, X or any chat."
            : "For Instagram, Reddit or TikTok, save it and upload it there.",
        ];
    }
  }
  const [happened, next] = news();

  const options = (
    <div className={css.options}>
      <fieldset className={css.shapes} disabled={filming}>
        <legend className="sr-only">Shape of the picture</legend>
        {(Object.keys(LABELS) as Shape[]).map((id) => (
          <label key={id}>
            <input
              type="radio"
              name="shape"
              value={id}
              checked={shape === id}
              onChange={() => chooseShape(id)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={css.shape}
              style={{ aspectRatio: `${SHAPES[id].w} / ${SHAPES[id].h}` }}
            />
            {LABELS[id]}
          </label>
        ))}
      </fieldset>
      <label className={css.check}>
        <input
          type="checkbox"
          checked={showWinRate}
          aria-disabled={filming || changing}
          onChange={(e) => chooseWinRate(e.target.checked)}
        />
        Show win rate
      </label>
    </div>
  );

  const filmButton = films && (
    <button
      type="button"
      onClick={startFilm}
      disabled={filming || changing}
      style={{ "--done": `${percent ?? 0}%` } as React.CSSProperties}
      className={`${plates.plate} ${sheet && ready ? plates.gold : ""} ${sheet ? "" : css.third}`}
    >
      {sheet && <Film className="h-4 w-4" />}
      <span className="tabular-nums">
        {filming ? `Making it, ${percent}%` : !sheet ? "Save video" : ready ? "Share video" : "Make a video"}
      </span>
    </button>
  );

  return (
    <div>
      {preview ? (
        <div className={css.preview}>
          <div ref={thumb} aria-hidden="true" className={css.thumb} />
          {options}
        </div>
      ) : (
        options
      )}
      {sheet ? (
        <div className={css.buttons}>
          <button
            type="button"
            onClick={sharePicture}
            disabled={drawing || filming}
            className={`${plates.plate} ${ready ? "" : plates.gold} ${films ? "" : css.wide}`}
          >
            <Share2 className="h-4 w-4" />
            <span>Share picture</span>
          </button>
          {filmButton}
        </div>
      ) : (
        <>
          <h3 className={css.shareOn}>Share it on</h3>
          <div className={css.buttons}>
            {PLACES.map((p) => (
              <button
                key={p.name}
                type="button"
                aria-label={`Copy the picture for ${p.name}`}
                onClick={() => copyPicture(p)}
                disabled={drawing || filming}
                // Gold is where it goes on. After a press that's the note, or the link in it.
                className={`${plates.plate} ${css.place} ${place || filming ? css.quiet : plates.gold} ${p === place ? css.picked : ""}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={p.logo} />
                </svg>
                <span>{p.name}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => copyPicture()}
              disabled={drawing || filming}
              className={`${plates.plate} ${films ? css.third : ""}`}
            >
              <span>Copy picture</span>
            </button>
            <button
              type="button"
              onClick={savePicture}
              disabled={drawing || filming}
              className={`${plates.plate} ${films ? css.third : ""}`}
            >
              <span>Save picture</span>
            </button>
            {filmButton}
          </div>
        </>
      )}
      <div role="status" className={`${css.note} ${sheet ? "" : css.steps}`}>
        <p>
          {happened && (
            <strong>
              {note && !["kept", "failed", "no film"].includes(note.what) && <Check aria-hidden="true" />}
              {happened}
            </strong>
          )}
          {next}
        </p>
        {place?.link && (
          <a
            href={place.link(text)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${plates.plate} ${plates.gold}`}
          >
            Open {place.name}
          </a>
        )}
      </div>
    </div>
  );
}
