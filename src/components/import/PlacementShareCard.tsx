"use client";
import { useEffect, useRef, useState } from "react";
import {
  finishLine,
  recordOf,
  recordWithHero,
  RESULT_LABEL,
  RESULT_TAGLINE,
  type BigFinish,
  type Result,
} from "@/lib/big-finishes";
import { logActivity } from "@/lib/activity-log";
import {
  captureCardBlob,
  copyCardImage,
  downloadCardImage,
  hasShareSheet,
  saveImage,
  shareImage,
} from "@/lib/share-image";
import { localDate } from "@/lib/constants";
import { TIER_MAP, col, renderTrophyDesign } from "@/components/profile/TrophyCase";
import { FINISH_THEMES, type FinishTheme } from "@/components/profile/BestFinishCard";
import {
  CornerFiligree,
  OrnamentalDivider,
  CardBackgroundPattern,
  AccentTopBar,
  InnerVignette,
} from "@/components/share/CardOrnaments";
import { CardPreview } from "@/components/share/CardPreview";
import { buildOptimizedImageUrl, resolveBackgroundPositionForImage } from "@/lib/profile-backgrounds";

// ── Placement Card ──

interface PlacementCardData {
  playerName: string;
  finish: BigFinish;
}

function formatDate(dateStr: string): string {
  const d = localDate(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Get the badge accent color that matches the placement type */
function badgeAccent(type: Result): string {
  const c = col(type);
  return c.from;
}

/** The trophy, large. Not with a transform: Safari would draw it small and blow that up. */
function LargeBadge({ finish }: { finish: BigFinish }) {
  const marble = (TIER_MAP[finish.eventType] || "marble") === "marble";
  return (
    <div style={{ zoom: marble ? 3.5 : 3 }}>
      {renderTrophyDesign(finish.eventType, 0, finish.result, "share-badge", 0)}
    </div>
  );
}

export function PlacementShareCard({ data, theme }: { data: PlacementCardData; theme?: FinishTheme }) {
  const t = theme || FINISH_THEMES[0];
  const { playerName, finish } = data;
  const accent = badgeAccent(finish.result);

  return (
    <div
      style={{ backgroundColor: t.surface, borderColor: t.border, width: 380 }}
      className="border rounded-xl overflow-hidden relative"
    >
      {t.backgroundImage && (
        <>
          <img
            src={buildOptimizedImageUrl(t.backgroundImage, 1080, 62)}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: resolveBackgroundPositionForImage(t.backgroundImage) }}
            loading="eager"
            decoding="async"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
          <div className="absolute inset-0" style={{ backgroundColor: `${t.surface}B8` }} />
        </>
      )}
      {/* Background pattern + vignette */}
      <CardBackgroundPattern color={t.accent} id="placement" opacity={0.04} />
      <InnerVignette opacity={0.2} />
      {/* Corner filigree */}
      <CornerFiligree color={t.accent} opacity={0.18} />
      {/* Accent top bar */}
      <AccentTopBar color={t.accent} />
      {/* Header */}
      <div style={{ backgroundColor: t.bg, borderColor: t.border }} className="px-5 py-3 relative">
        <p style={{ color: t.accent }} className="text-[11px] uppercase tracking-[0.25em] text-center font-black">
          {finish.eventType || "Event"} Finish
        </p>
      </div>
      <OrnamentalDivider color={t.accent} className="mx-3" />

      <div className="px-5 pt-4 pb-4 relative">
        {/* Badge */}
        <div className="flex items-center justify-center mb-4" style={{ height: 80 }}>
          <LargeBadge finish={finish} />
        </div>

        {/* Placement label */}
        <div className="text-center mb-3">
          <p style={{ color: accent }} className="text-2xl font-black tracking-tight">
            {RESULT_LABEL[finish.result]}
          </p>
        </div>

        {/* Event info */}
        <div className="text-center">
          <p style={{ color: t.text }} className="text-sm font-bold leading-tight">
            {finish.eventName}
          </p>
          <p style={{ color: t.text }} className="text-xs mt-1 opacity-80">
            {finish.format}
            {finish.eventType ? ` \u00b7 ${finish.eventType}` : ""}
            {" \u00b7 "}
            {formatDate(finish.date)}
          </p>
        </div>

        {/* Player */}
        <div style={{ backgroundColor: t.bg }} className="rounded-lg p-3 mt-4 text-center">
          <p style={{ color: t.accent }} className="text-lg font-black">
            {playerName}
          </p>
          <p style={{ color: t.text }} className="text-xs mt-0.5 opacity-80">
            {recordOf(finish)}
            {finish.hero && finish.hero !== "Unknown" && ` with ${finish.hero}`}
          </p>
        </div>

        {/* Tagline */}
        <p style={{ color: t.text }} className="text-xs text-center mt-3 italic opacity-75">
          {RESULT_TAGLINE[finish.result]}
        </p>
      </div>

      {/* Footer */}
      <OrnamentalDivider color={t.accent} className="mx-3" />
      <div style={{ backgroundColor: t.bg }} className="px-5 py-2.5 relative">
        <p style={{ color: t.accent }} className="text-xs text-center tracking-wider font-semibold opacity-80">
          fabstats.net
        </p>
      </div>
    </div>
  );
}

// ── Share Modal ──

interface PlacementShareModalProps {
  playerName: string;
  finish: BigFinish;
  onClose: () => void;
}

export function PlacementShareModal({ playerName, finish, onClose }: PlacementShareModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [selectedTheme, setSelectedTheme] = useState(FINISH_THEMES[0]);
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "text-copied" | "sharing">("idle");
  // Phones only open their share sheet right after a tap, so there the picture is made ahead
  const [sheet] = useState(hasShareSheet);
  const [picture, setPicture] = useState<{ theme: FinishTheme; blob: Blob | null }>();
  const waiting = sheet && picture?.theme !== selectedTheme;

  useEffect(() => {
    if (!sheet || !cardRef.current) return;
    let current = true;
    captureCardBlob(cardRef.current, { backgroundColor: selectedTheme.bg }).then((blob) => {
      if (current) setPicture({ theme: selectedTheme, blob });
    });
    return () => {
      current = false;
    };
  }, [sheet, selectedTheme]);

  const cardData: PlacementCardData = { playerName, finish };
  const shareText = `${finishLine(finish)}, ${recordWithHero(finish)}`;

  async function handleShare() {
    if (!picture?.blob) return handleCopy();
    logActivity("placement_share", finish.eventName);
    const opened = await shareImage(picture.blob, {
      fileName: "placement.png",
      shareTitle: "FaB Stats — Event Placement",
      shareText,
    });
    if (!opened) saveImage(picture.blob, "placement.png");
  }

  async function handleCopy() {
    logActivity("placement_share", finish.eventName);
    setShareStatus("sharing");
    const result = await copyCardImage(cardRef.current, {
      backgroundColor: selectedTheme.bg,
      fileName: "placement.png",
      shareTitle: "FaB Stats — Event Placement",
      shareText,
      fallbackText: shareText,
    });
    if (result === "image" || result === "shared") {
      setShareStatus("copied");
      setTimeout(() => {
        setShareStatus("idle");
        onClose();
      }, 1500);
    } else if (result === "text") {
      setShareStatus("text-copied");
      setTimeout(() => {
        setShareStatus("idle");
        onClose();
      }, 2000);
    } else {
      setShareStatus("idle");
    }
  }

  async function handleDownload() {
    logActivity("placement_share", finish.eventName);
    setShareStatus("sharing");
    await downloadCardImage(cardRef.current, { backgroundColor: selectedTheme.bg, fileName: "placement.png" });
    setShareStatus("idle");
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-fab-surface border border-fab-border rounded-xl max-w-lg w-full mx-4 overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex shrink-0 items-center justify-between px-4 py-3 border-b border-fab-border">
          <h3 className="text-sm font-semibold text-fab-text">Share Your Finish</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="-m-2 rounded-md p-2.5 text-fab-muted hover:text-fab-text transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* On a small phone this part scrolls, so the buttons below stay in view */}
        <div className="min-h-0 overflow-y-auto">
          {/* Card preview. Every theme gets a card of its own: the picture of the last one may still be in the making. */}
          <div className="px-4 pt-3 pb-2 sm:p-4">
            <CardPreview ref={cardRef}>
              <PlacementShareCard key={selectedTheme.id} data={cardData} theme={selectedTheme} />
            </CardPreview>
          </div>

          {/* Theme picker */}
          <div className="pb-3">
            <p className="px-4 text-[10px] text-fab-muted uppercase tracking-wider font-medium mb-1.5 sm:mb-2">Theme</p>
            <div className="flex gap-2 overflow-x-auto px-4">
              {FINISH_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  aria-pressed={selectedTheme.id === theme.id}
                  onClick={() => setSelectedTheme(theme)}
                  className={`w-16 shrink-0 sm:w-auto sm:shrink rounded-lg p-2 text-center transition-all border ${
                    selectedTheme.id === theme.id
                      ? "border-fab-gold ring-1 ring-fab-gold/30"
                      : "border-fab-border hover:border-fab-muted"
                  }`}
                >
                  <div className="h-8 rounded-md overflow-hidden border border-white/10 mb-1.5 relative">
                    {theme.backgroundImage ? (
                      <>
                        <img
                          src={buildOptimizedImageUrl(theme.backgroundImage, 260, 46)}
                          alt=""
                          className="absolute inset-0 w-full h-full object-cover"
                          style={{ objectPosition: resolveBackgroundPositionForImage(theme.backgroundImage) }}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = "none";
                          }}
                        />
                        <div className="absolute inset-0" style={{ backgroundColor: `${theme.surface}99` }} />
                      </>
                    ) : (
                      <div
                        className="absolute inset-0"
                        style={{ background: `linear-gradient(135deg, ${theme.bg}, ${theme.surface})` }}
                      />
                    )}
                    <div className="absolute top-0 left-0 right-0 h-0.5" style={{ backgroundColor: theme.accent }} />
                  </div>
                  <p className="text-[10px] text-fab-muted">{theme.label}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Share or copy, and save */}
        <div className="flex shrink-0 gap-2 border-t border-fab-border px-4 py-3">
          <button
            onClick={sheet ? handleShare : handleCopy}
            disabled={waiting || shareStatus === "sharing"}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors disabled:opacity-50"
          >
            {shareStatus === "sharing"
              ? "Capturing..."
              : shareStatus === "copied"
                ? "Image Copied!"
                : shareStatus === "text-copied"
                  ? "Text Copied"
                  : sheet
                    ? "Share"
                    : "Copy Image"}
          </button>
          <button
            onClick={handleDownload}
            disabled={shareStatus === "sharing"}
            className="px-4 py-2.5 rounded-lg text-sm font-medium border border-fab-border text-fab-muted hover:text-fab-text hover:border-fab-muted transition-colors disabled:opacity-50"
            title="Save Image"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
