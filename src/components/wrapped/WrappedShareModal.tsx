"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Download, Share2, X } from "lucide-react";
import { CardPreview } from "@/components/share/CardPreview";
import { logActivity } from "@/lib/activity-log";
import { canShareImages, captureCardBlob, handOverImage, saveImage, shareImage, type ShareResult } from "@/lib/share-image";
import type { WrappedStats } from "@/lib/wrapped";
import { WrappedPicture } from "./WrappedPicture";

const DONE: Record<ShareResult, string> = {
  image: "Picture copied. Paste it into a chat or a post.",
  shared: "",
  text: "This browser can't copy pictures, so the text was copied. Save the picture to post it.",
  failed: "That didn't work. Save the picture instead.",
};

/** Waits for an image. If it fails, its onError puts another one there, which counts as well. */
const ready = (img: HTMLImageElement) =>
  img.decode().catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    await img.decode().catch(() => {});
  });

export function WrappedShareModal({ year, playerName, stats, onClose }: {
  year: string;
  playerName?: string;
  stats: WrappedStats;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const picture = useRef<Promise<Blob | null> | null>(null);
  const [showWinRate, setShowWinRate] = useState(true);
  const [drawn, setDrawn] = useState<boolean | null>(null);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState("");
  const [sheet] = useState(canShareImages);
  const drawing = drawn !== showWinRate;
  const busy = drawing || sharing;

  const fileName = `fab-stats-${year}-wrapped.png`;
  const text = {
    fileName,
    shareTitle: `${year} Wrapped`,
    shareText: `My ${year} in Flesh and Blood. Get yours: https://www.fabstats.net/wrapped`,
    fallbackText: `My ${year} in Flesh and Blood: ${stats.totalMatches} matches at ${stats.totalEvents} events. Get yours: https://www.fabstats.net/wrapped`,
  };

  // Drawn as soon as the window is open: a phone only shows its share sheet right after the tap.
  // Until then the buttons wait.
  useEffect(() => {
    let current = true;
    picture.current = (async () => {
      const card = cardRef.current;
      if (!card) return null;
      await Promise.all(Array.from(card.querySelectorAll("img"), ready));
      return current ? captureCardBlob(card, { backgroundColor: "#12100a", pixelRatio: 3, waitForImages: true }) : null;
    })();
    picture.current.catch(() => {}).then(() => { if (current) setDrawn(showWinRate); });
    return () => { current = false; };
  }, [showWinRate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function share() {
    logActivity("wrapped_share", year);
    setSharing(true);
    setNote("");
    const blob = (await picture.current) ?? null;
    const done = sheet && blob && (await shareImage(blob, text));
    setNote(DONE[done ? "shared" : await handOverImage(blob, text)]);
    setSharing(false);
  }

  async function save() {
    logActivity("wrapped_share", year);
    setNote(saveImage((await picture.current) ?? null, fileName) ? "Picture saved." : "The picture couldn't be made. Please try again.");
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Share your ${year}`}
        className="mx-4 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl border border-fab-border bg-fab-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-fab-border px-4 py-3">
          <h3 className="text-sm font-semibold text-fab-text">Share your {year}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-2 rounded-md p-2.5 text-fab-muted transition-colors hover:text-fab-text">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 pb-3">
          <CardPreview ref={cardRef}>
            <WrappedPicture year={year} playerName={playerName} stats={stats} showWinRate={showWinRate} />
          </CardPreview>
        </div>

        <div className="space-y-3 px-4 pb-4">
          <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-fab-muted">
            <input type="checkbox" checked={showWinRate} onChange={(e) => { setShowWinRate(e.target.checked); setNote(""); }} className="h-4 w-4 accent-fab-gold" />
            Show my win rate
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={share}
              disabled={busy}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-fab-gold px-4 text-sm font-semibold text-fab-bg transition-colors hover:bg-fab-gold-light disabled:opacity-60"
            >
              {note === DONE.image ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
              {sheet ? "Share" : "Copy picture"}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-fab-border px-4 text-sm font-semibold text-fab-muted transition-colors hover:border-fab-gold/45 hover:text-fab-text disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              Save
            </button>
          </div>
          <p role="status" className="min-h-5 text-xs text-fab-muted">{drawing ? "Drawing your picture…" : note}</p>
        </div>
      </div>
    </div>
  );
}
