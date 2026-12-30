"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Download, Film, Share2 } from "lucide-react";
import { logActivity } from "@/lib/activity-log";
import { canShareImages, handOverImage, saveImage, shareImage } from "@/lib/share-image";
import type { Fonts } from "./canvas";
import plates from "../plates.module.css";
import css from "./pack.module.css";
import { canMakeFilm, makeFilm, makePicture, SHAPES, type Picture, type Shape } from "./share";
import type { PackView } from "./view";

/** Until the light of the last card has settled */
const CALM_MS = 1100;

const LABELS: Record<Shape, string> = { post: "Post", story: "Story" };

type Note = "copied" | "words" | "unshared" | "saved" | "failed" | "filmed" | "film saved" | "no film";

/** The year card as a picture or a film, for wherever the player posts. */
export function SharePanel({
  view,
  fonts,
  year,
  text,
  about,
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
  /** Stands under the title until there is news */
  about?: string;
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
  const [phone] = useState(canShareImages);
  const thumb = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);

  const what = `${shape} ${edition}`;
  const filming = percent !== null;
  // Never the old picture for somebody who just took the win rate off it
  const drawing = changing || picture?.of !== what;
  const blob = picture?.made?.blob ?? null;
  const name = (extension: string) => `fab-stats-${year}-wrapped.${extension}`;
  const words = { shareTitle: `${year} Wrapped`, shareText: text, fallbackText: text };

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

  async function sharePicture() {
    logActivity("wrapped_share", year);
    if (phone && blob && (await shareImage(blob, { ...words, fileName: name("png") }))) return;
    const done = await handOverImage(blob, { ...words, fileName: name("png") });
    setNote(done === "image" ? "copied" : done === "text" ? "words" : done === "failed" ? "unshared" : null);
  }

  function savePicture() {
    logActivity("wrapped_share", year);
    setNote(saveImage(blob, name("png")) ? "saved" : "failed");
  }

  async function handOverFilm(made: Blob) {
    logActivity("wrapped_share", year);
    if (phone && (await shareImage(made, { ...words, fileName: name("mp4") }))) return;
    saveImage(made, name("mp4"));
    setNote("film saved");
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
      if (phone) setNote("filmed");
      else await handOverFilm(made);
    } catch {
      if (!abort.signal.aborted) setNote("no film");
    }
    setPercent(null);
  }

  const news: Record<Note, React.ReactNode> = {
    copied: (
      <>
        Picture copied. Paste it into a chat or a{" "}
        <a
          href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-fab-gold-light underline underline-offset-4"
        >
          post on X
        </a>
        .
      </>
    ),
    words: "This browser can't copy pictures, so the text was copied. Save the picture to post it.",
    unshared: "That didn't work. Save the picture instead.",
    saved: "Picture saved.",
    failed: "The picture couldn't be made. Please try again.",
    filmed: "Your video is ready.",
    "film saved": "Video saved. It's ready to post.",
    "no film": "The video couldn't be made on this device. The picture works.",
  };
  const ready = film?.of === what;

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
        Show my win rate
      </label>
    </div>
  );

  return (
    <div>
      <p role="status" className={css.sub}>
        {note ? news[note] : about}
      </p>
      {preview ? (
        <div className={css.preview}>
          <div ref={thumb} aria-hidden="true" className={css.thumb} />
          {options}
        </div>
      ) : (
        options
      )}
      <div className={css.buttons}>
        <button
          type="button"
          onClick={sharePicture}
          disabled={drawing || filming}
          className={`${plates.plate} ${ready && phone ? "" : plates.gold} ${phone && films ? "" : css.wide}`}
        >
          {phone ? <Share2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          <span>{phone ? "Share picture" : "Copy picture"}</span>
        </button>
        {!phone && (
          <button
            type="button"
            onClick={savePicture}
            disabled={drawing || filming}
            className={`${plates.plate} ${films ? "" : css.wide}`}
          >
            <Download className="h-4 w-4" />
            <span>Save picture</span>
          </button>
        )}
        {films && (
          <button
            type="button"
            onClick={startFilm}
            disabled={filming || changing}
            style={{ "--done": `${percent ?? 0}%` } as React.CSSProperties}
            className={`${plates.plate} ${ready && phone ? plates.gold : ""}`}
          >
            <Film className="h-4 w-4" />
            <span className="tabular-nums">
              {filming ? `Making it, ${percent}%` : phone ? (ready ? "Share video" : "Make a video") : "Save video"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
