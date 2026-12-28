"use client";
import { useRef, useState } from "react";
import { MatchResult, type EventStats } from "@/types";
import { logActivity } from "@/lib/activity-log";
import { copyCardImage, downloadCardImage } from "@/lib/share-image";
import { getHeroByName } from "@/lib/heroes";
import { localDate } from "@/lib/constants";
import { HeroImg } from "@/components/heroes/HeroImg";
import { FINISH_THEMES, type FinishTheme } from "@/components/profile/BestFinishCard";
import { buildOptimizedImageUrl, resolveBackgroundPositionForImage } from "@/lib/profile-backgrounds";
import type { PlayoffFinish } from "@/lib/stats";
import {
  TIER_MAP,
  col,
  glowFilter,
  renderTrophyDesign,
} from "@/components/profile/TrophyCase";
import { CornerFiligree, OrnamentalDivider, CardBackgroundPattern, AccentTopBar, InnerVignette } from "@/components/share/CardOrnaments";
import { CardPreview } from "@/components/share/CardPreview";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { splitNotes } from "@/lib/match-notes";

// ── Card ──

interface EventShareData {
  event: EventStats;
  playerName: string;
}

function formatDate(dateStr: string): string {
  const d = localDate(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const playoffRank: Record<string, number> = { "Finals": 4, "Top 4": 3, "Top 8": 2, "Playoff": 2, "Skirmish": 1 };

function getPlacement(event: EventStats): { label: string; type: PlayoffFinish["type"] } | null {
  let bestLabel: string | null = null;
  let bestRank = 0;
  for (const match of event.matches) {
    const roundInfo = splitNotes(match.notes).round;
    if (!roundInfo) continue;
    const rank = playoffRank[roundInfo] ?? (/^Round P/i.test(roundInfo) ? 2 : 0);
    if (rank > bestRank) {
      bestRank = rank;
      bestLabel = roundInfo === "Playoff" || /^Round P/i.test(roundInfo) ? "Top 8" : roundInfo;
    }
  }
  if (!bestLabel) return null;
  const typeMap: Record<string, PlayoffFinish["type"]> = { "Finals": "finalist", "Top 4": "top4", "Top 8": "top8" };
  // Check if they won the finals
  const finalsMatch = event.matches.find((m) => splitNotes(m.notes).round === "Finals");
  if (finalsMatch && finalsMatch.result === MatchResult.Win) return { label: "Champion", type: "champion" };
  return { label: bestLabel, type: typeMap[bestLabel] || "top8" };
}

function PlacementBadge({ event, theme }: { event: EventStats; theme: FinishTheme }) {
  const placement = getPlacement(event);
  if (!placement) return null;
  const tier = TIER_MAP[event.eventType || ""] || "marble";
  const c = col(placement.type);
  const id = "event-share-badge";
  const wrapperStyle = { transform: "scale(2.5)", transformOrigin: "center" as const, filter: glowFilter(placement.type) };

  let badge;
  badge = renderTrophyDesign(event.eventType || "Other", 0, placement.type, id, 0);

  return (
    <div className="text-center mb-3">
      <div className="flex items-center justify-center h-20 mb-2">
        <div style={wrapperStyle}>{badge}</div>
      </div>
      <p style={{ color: c.from }} className="text-lg font-black">{placement.label}</p>
    </div>
  );
}

export function EventShareCardInner({ data, theme }: { data: EventShareData; theme?: FinishTheme }) {
  const t = theme || FINISH_THEMES[0];
  const { event, playerName } = data;

  // Determine shared hero (if all matches use same hero)
  const heroes = new Set(event.matches.map((m) => m.heroPlayed).filter((h) => h && h !== "Unknown"));
  const sharedHero = heroes.size === 1 ? [...heroes][0]! : null;
  const heroInfo = sharedHero ? getHeroByName(sharedHero) : null;
  const heroClass = heroInfo?.classes[0];

  const isPositive = event.wins >= event.losses;

  return (
    <div style={{ backgroundColor: t.surface, borderColor: t.border, width: 380 }} className="border rounded-xl overflow-hidden relative">
      {t.backgroundImage && (
        <>
          <img
            src={buildOptimizedImageUrl(t.backgroundImage, 1080, 62)}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: resolveBackgroundPositionForImage(t.backgroundImage) }}
            loading="eager"
            decoding="async"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          <div className="absolute inset-0" style={{ backgroundColor: `${t.surface}B8` }} />
        </>
      )}
      {/* Background pattern + vignette */}
      <CardBackgroundPattern color={t.accent} id="event" opacity={0.04} />
      <InnerVignette opacity={0.2} />
      {/* Corner filigree */}
      <CornerFiligree color={t.accent} opacity={0.18} />
      {/* Accent top bar */}
      <AccentTopBar color={t.accent} />
      {/* Header */}
      <div style={{ backgroundColor: t.backgroundImage ? `${t.bg}CC` : t.bg, borderColor: t.border }} className="px-5 py-3 relative">
        <p style={{ color: t.accent }} className="text-[11px] uppercase tracking-[0.25em] text-center font-black">
          {event.eventType && event.eventType !== "Other" ? event.eventType : "Event"} Result
        </p>
      </div>
      <OrnamentalDivider color={t.accent} className="mx-3" />

      <div className="px-5 pt-4 pb-4 relative">
        {/* Placement badge */}
        <PlacementBadge event={event} theme={t} />

        {/* Record */}
        <div className="text-center mb-3">
          <div className="inline-flex items-center gap-3">
            <span style={{ color: "#4ade80" }} className="text-4xl font-black">
              {event.wins}
            </span>
            <span style={{ color: t.dim }} className="text-2xl font-light">-</span>
            <span style={{ color: "#f87171" }} className="text-4xl font-black">
              {event.losses}
            </span>
            {event.draws > 0 && (
              <>
                <span style={{ color: t.dim }} className="text-2xl font-light">-</span>
                <span style={{ color: t.muted }} className="text-4xl font-black">{event.draws}</span>
              </>
            )}
          </div>
          <p style={{ color: isPositive ? "#4ade80" : "#f87171" }} className="text-sm font-semibold mt-1">
            {event.winRate.toFixed(0)}% Win Rate
          </p>
        </div>

        {/* Event info */}
        <div className="text-center">
          <p style={{ color: t.text }} className="text-sm font-bold leading-tight">{event.eventName}</p>
          <p style={{ color: t.dim }} className="text-xs mt-1">
            {event.format === "Classic Constructed" ? "CC" : event.format}
            {event.eventType && event.eventType !== "Other" ? ` \u00b7 ${event.eventType}` : ""}
            {" \u00b7 "}{formatDate(event.eventDate)}
          </p>
        </div>

        {/* Player */}
        <div style={{ backgroundColor: t.backgroundImage ? `${t.bg}CC` : t.bg }} className="rounded-lg p-3 mt-4 text-center">
          <p style={{ color: t.muted }} className="text-[10px] uppercase tracking-widest mb-1">Player</p>
          <p style={{ color: t.accent }} className="text-lg font-black">{playerName}</p>
          {sharedHero && (
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <HeroImg name={sharedHero} size="sm" />
              <span style={{ color: t.dim }} className="text-xs">{sharedHero}</span>
            </div>
          )}
        </div>

        {/* Tagline */}
        <p style={{ color: t.dim }} className="text-[10px] text-center mt-3 italic">
          {(() => {
            const p = getPlacement(event);
            if (p?.type === "champion") return "Standing at the top.";
            if (p?.type === "finalist") return "So close to glory.";
            if (p?.type === "top4") return "Among the best.";
            if (p?.type === "top8") return "Making their mark.";
            return event.wins > event.losses ? "A tournament to remember." : event.wins === event.losses ? "A hard-fought day." : "Learning from every match.";
          })()}
        </p>
      </div>

      {/* Footer */}
      <OrnamentalDivider color={t.accent} className="mx-3" />
      <div style={{ backgroundColor: t.backgroundImage ? `${t.bg}CC` : t.bg }} className="px-5 py-2.5 relative">
        <p style={{ color: t.accent }} className="text-[11px] text-center tracking-wider font-semibold opacity-50">fabstats.net</p>
      </div>
    </div>
  );
}

// ── Share Modal ──

interface EventShareModalProps {
  event: EventStats;
  playerName: string;
  onClose: () => void;
}

export function EventShareModal({ event, playerName, onClose }: EventShareModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [selectedTheme, setSelectedTheme] = useState(FINISH_THEMES[0]);
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "text-copied" | "sharing">("idle");

  const cardData: EventShareData = { event, playerName };

  async function handleCopy() {
    const shareText = `${playerName} went ${event.wins}-${event.losses}${event.draws > 0 ? `-${event.draws}` : ""} at ${event.eventName}`;

    logActivity("event_share");
    setShareStatus("sharing");
    const result = await copyCardImage(cardRef.current, {
      backgroundColor: selectedTheme.bg, fileName: "event-result.png",
      shareTitle: "FaB Stats — Event Result", shareText, fallbackText: shareText,
    });
    if (result === "image" || result === "shared") {
      setShareStatus("copied");
      setTimeout(() => { setShareStatus("idle"); onClose(); }, 1500);
    } else if (result === "text") {
      setShareStatus("text-copied");
      setTimeout(() => { setShareStatus("idle"); onClose(); }, 2000);
    } else {
      setShareStatus("idle");
    }
  }

  async function handleDownload() {
    logActivity("event_share");
    setShareStatus("sharing");
    await downloadCardImage(cardRef.current, { backgroundColor: selectedTheme.bg, fileName: "event-result.png" });
    setShareStatus("idle");
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-fab-surface border border-fab-border rounded-xl max-w-lg w-full mx-4 overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Modal header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-fab-border">
          <h3 className="text-sm font-semibold text-fab-text">Share Event Result</h3>
          <button onClick={onClose} aria-label="Close" className="-m-2 rounded-md p-2.5 text-fab-muted hover:text-fab-text transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Card preview */}
        <div className="px-4 pt-3 pb-2 sm:p-4">
          <CardPreview ref={cardRef}>
            <ErrorBoundary
              label="EventShareCard"
              fallback={<div className="w-[380px] max-w-full rounded-xl border border-fab-border bg-fab-bg p-6 text-center text-sm text-fab-muted">Couldn&apos;t render the share card for this event.</div>}
            >
              <EventShareCardInner data={cardData} theme={selectedTheme} />
            </ErrorBoundary>
          </CardPreview>
        </div>

        {/* Theme picker */}
        <div className="px-4 pb-2 sm:pb-3">
          <p className="text-[10px] text-fab-muted uppercase tracking-wider font-medium mb-1.5 sm:mb-2">Theme</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {FINISH_THEMES.map((theme) => (
              <button
                key={theme.id}
                onClick={() => setSelectedTheme(theme)}
                className={`rounded-lg p-2 text-center transition-all border ${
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
                        fetchPriority="low"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      <div className="absolute inset-0" style={{ backgroundColor: `${theme.surface}99` }} />
                    </>
                  ) : (
                    <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${theme.bg}, ${theme.surface})` }} />
                  )}
                  <div className="absolute top-0 left-0 right-0 h-0.5" style={{ backgroundColor: theme.accent }} />
                </div>
                <p className="text-[10px] text-fab-muted leading-tight">{theme.label}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Copy + Download buttons */}
        <div className="px-4 pb-3 sm:pb-4 flex gap-2">
          <button onClick={handleCopy} disabled={shareStatus === "sharing"} className="flex-1 py-2.5 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors disabled:opacity-50">
            {shareStatus === "sharing" ? "Capturing..." : shareStatus === "copied" ? "Image Copied!" : shareStatus === "text-copied" ? "Link Copied" : "Copy Image"}
          </button>
          <button onClick={handleDownload} disabled={shareStatus === "sharing"} className="px-4 py-2.5 rounded-lg text-sm font-medium border border-fab-border text-fab-muted hover:text-fab-text hover:border-fab-muted transition-colors disabled:opacity-50" title="Save Image">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
