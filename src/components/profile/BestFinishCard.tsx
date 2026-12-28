"use client";
import { useMemo, useRef, useState } from "react";
import { logActivity } from "@/lib/activity-log";
import { copyCardImage, downloadCardImage } from "@/lib/share-image";
import { localDate } from "@/lib/constants";
import { buildOptimizedImageUrl, resolveBackgroundPositionForImage } from "@/lib/profile-backgrounds";
import { CornerFiligree, OrnamentalDivider, CardBackgroundPattern, AccentTopBar, InnerVignette } from "@/components/share/CardOrnaments";
import { CardPreview } from "@/components/share/CardPreview";
import { useAuth } from "@/contexts/AuthContext";
import { useProfileBackgroundCatalog } from "@/hooks/useProfileBackgroundCatalog";
import { appendCatalogBackgroundThemes } from "@/lib/catalog-share-themes";
import { useTeamOnce } from "@/hooks/useTeam";


export interface FinishTheme {
  id: string;
  label: string;
  bg: string;
  surface: string;
  border: string;
  accent: string;
  text: string;
  muted: string;
  dim: string;
  trophy: string;
  backgroundImage?: string;
}

export const FINISH_THEMES: FinishTheme[] = [
  {
    id: "gold",
    label: "Gold",
    bg: "#0c0a04",
    surface: "#161208",
    border: "#3d3010",
    accent: "#c9a84c",
    text: "#fff8e1",
    muted: "#9a8a5a",
    dim: "#6b5f3a",
    trophy: "#fbbf24",
    backgroundImage: "/backgrounds/fab-official/monarch-key-art.webp",
  },
  {
    id: "platinum",
    label: "Platinum",
    bg: "#08080c",
    surface: "#101018",
    border: "#282840",
    accent: "#a5b4fc",
    text: "#eef2ff",
    muted: "#7a80b0",
    dim: "#4a4e78",
    trophy: "#c7d2fe",
    backgroundImage: "/backgrounds/fab-official/hunted-key-art.webp",
  },
  {
    id: "emerald",
    label: "Emerald",
    bg: "#040c08",
    surface: "#0a1810",
    border: "#1a3828",
    accent: "#34d399",
    text: "#ecfdf5",
    muted: "#5a9a78",
    dim: "#3a6b50",
    trophy: "#6ee7b7",
    backgroundImage: "/backgrounds/fab-official/tales-of-aria-key-art.webp",
  },
  {
    id: "flame",
    label: "Flame",
    bg: "#0c0604",
    surface: "#1a0e08",
    border: "#3d2010",
    accent: "#f97316",
    text: "#fff7ed",
    muted: "#9a7050",
    dim: "#6b4a30",
    trophy: "#fb923c",
    backgroundImage: "/backgrounds/fab-official/hunted-fang-adult.webp",
  },
  {
    id: "diamond",
    label: "Diamond",
    bg: "#060a0c",
    surface: "#0c1418",
    border: "#1a2a38",
    accent: "#22d3ee",
    text: "#ecfeff",
    muted: "#5a8a98",
    dim: "#3a5a68",
    trophy: "#67e8f9",
    backgroundImage: "/backgrounds/fab-official/high-seas-puffin.webp",
  },
  {
    id: "playmat-aria",
    label: "Aria Playmat",
    bg: "#0d1712",
    surface: "#14231c",
    border: "#2e4e3d",
    accent: "#7ee0bb",
    text: "#eafdf4",
    muted: "#8bb9a6",
    dim: "#557764",
    trophy: "#6ee7b7",
    backgroundImage: "/backgrounds/fab-official/lore-aria-matte.webp",
  },
  {
    id: "playmat-solana",
    label: "Solana Playmat",
    bg: "#1b1509",
    surface: "#241b0c",
    border: "#5b4520",
    accent: "#f5d26c",
    text: "#fff6dc",
    muted: "#b9a678",
    dim: "#8a7750",
    trophy: "#facc15",
    backgroundImage: "/backgrounds/fab-official/lore-solana-matte.webp",
  },
  {
    id: "playmat-volcor",
    label: "Volcor Playmat",
    bg: "#1b0d09",
    surface: "#26130f",
    border: "#5b2f20",
    accent: "#fb923c",
    text: "#fff2eb",
    muted: "#c08d78",
    dim: "#875c4d",
    trophy: "#fb923c",
    backgroundImage: "/backgrounds/fab-official/lore-volcor-matte.webp",
  },
];

interface BestFinishData {
  playerName: string;
  finishLabel: string;
  eventName: string;
  eventDate: string;
  totalMatches: number;
  winRate: number;
  topHero?: string;
}

function formatDate(dateStr: string): string {
  const d = localDate(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function getFinishEmoji(label: string): string {
  switch (label.toLowerCase()) {
    case "champion": return "1st";
    case "finalist": return "2nd";
    case "top 4": return "T4";
    case "top 8": return "T8";
    default: return label;
  }
}

function getFinishTagline(label: string): string {
  switch (label.toLowerCase()) {
    case "champion": return "Standing at the top.";
    case "finalist": return "So close to glory.";
    case "top 4": return "Among the best.";
    case "top 8": return "Making their mark.";
    default: return "A finish to remember.";
  }
}

export function BestFinishCard({ data, theme }: { data: BestFinishData; theme?: FinishTheme }) {
  const t = theme || FINISH_THEMES[0];
  const { playerName, finishLabel, eventName, eventDate, totalMatches, winRate, topHero } = data;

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
      <CardBackgroundPattern color={t.accent} id="bestfinish" opacity={0.04} />
      <InnerVignette opacity={0.2} />
      {/* Corner filigree */}
      <CornerFiligree color={t.accent} opacity={0.18} />
      {/* Accent top bar */}
      <AccentTopBar color={t.accent} />
      {/* Header */}
      <div style={{ backgroundColor: t.bg, borderColor: t.border }} className="px-5 py-3 relative">
        <p style={{ color: t.accent }} className="text-[11px] uppercase tracking-[0.25em] text-center font-black">Best Finish</p>
      </div>
      <OrnamentalDivider color={t.accent} className="mx-3" />

      <div className="px-5 pt-4 pb-4 relative">
        {/* Trophy placement */}
        <div className="text-center mb-3">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-2" style={{ backgroundColor: `${t.trophy}15`, border: `2px solid ${t.trophy}40` }}>
            <span style={{ color: t.trophy }} className="text-2xl font-black">{getFinishEmoji(finishLabel)}</span>
          </div>
          <p style={{ color: t.trophy }} className="text-2xl font-black tracking-tight">{finishLabel}</p>
        </div>

        {/* Event name */}
        <div className="text-center">
          <p style={{ color: t.text }} className="text-sm font-bold leading-tight">{eventName}</p>
          <p style={{ color: t.text, opacity: 0.5 }} className="text-xs mt-1">{formatDate(eventDate)}</p>
        </div>

        {/* Player */}
        <div style={{ backgroundColor: t.bg }} className="rounded-lg p-3 mt-3 text-center">
          <p style={{ color: t.text, opacity: 0.6 }} className="text-[10px] uppercase tracking-widest font-semibold mb-1">Player</p>
          <p style={{ color: t.accent }} className="text-lg font-black">{playerName}</p>
          {topHero && (
            <p style={{ color: t.text, opacity: 0.5 }} className="text-xs mt-0.5">{topHero}</p>
          )}
        </div>

        {/* Stats row */}
        <div className="mt-3 flex justify-center gap-8">
          <div className="text-center">
            <p style={{ color: t.text }} className="text-2xl font-black">{totalMatches}</p>
            <p style={{ color: t.text, opacity: 0.6 }} className="text-[10px] uppercase font-semibold">Matches</p>
          </div>
          <div className="text-center">
            <p style={{ color: winRate >= 50 ? t.trophy : t.text }} className="text-2xl font-black">{winRate.toFixed(0)}%</p>
            <p style={{ color: t.text, opacity: 0.6 }} className="text-[10px] uppercase font-semibold">Win Rate</p>
          </div>
        </div>

        {/* Tagline */}
        <p style={{ color: t.text, opacity: 0.4 }} className="text-[10px] text-center mt-2 italic">
          {getFinishTagline(finishLabel)}
        </p>
      </div>

      {/* Footer */}
      <OrnamentalDivider color={t.accent} className="mx-3" />
      <div style={{ backgroundColor: t.bg }} className="px-5 py-2.5 relative">
        <p style={{ color: t.accent }} className="text-[11px] text-center tracking-wider font-semibold opacity-50">fabstats.net</p>
      </div>
    </div>
  );
}

/** Build URL params for a shareable best finish link */
export function buildBestFinishUrl(
  baseUrl: string,
  playerName: string,
  finishLabel: string,
  eventName: string,
  eventDate: string,
  totalMatches: number,
  winRate: number,
  topHero?: string,
): string {
  const params = new URLSearchParams({
    p: playerName,
    f: finishLabel,
    e: eventName,
    ed: eventDate,
    m: String(totalMatches),
    wr: String(Math.round(winRate)),
  });
  if (topHero) params.set("h", topHero);
  return `${baseUrl}/achievements/best-finish?${params.toString()}`;
}

export function BestFinishShareModal({
  playerName,
  bestFinish,
  totalMatches,
  winRate,
  topHero,
  onClose,
}: {
  playerName: string;
  bestFinish: { label: string; eventName: string; eventDate: string };
  totalMatches: number;
  winRate: number;
  topHero?: string;
  onClose: () => void;
}) {
  const THEME_PAGE_SIZE = 16;
  const { isAdmin, profile } = useAuth();
  const { options: backgroundOptions } = useProfileBackgroundCatalog(Boolean(isAdmin));
  const { team } = useTeamOnce(profile?.teamId || null);
  const cardRef = useRef<HTMLDivElement>(null);
  const themeOptions = useMemo(() => {
    const base = appendCatalogBackgroundThemes(FINISH_THEMES, backgroundOptions, (background, index, baseTheme) => ({
      ...baseTheme,
      id: `catalog-${background.id}-${index}`,
      label: background.label,
      backgroundImage: background.imageUrl,
    }));
    if (team?.backgroundUrl) {
      base.splice(1, 0, {
        ...FINISH_THEMES[0],
        id: `team-${team.id}`,
        label: team.name,
        backgroundImage: team.backgroundUrl,
      });
    }
    return base;
  }, [backgroundOptions, team]);
  const [selectedThemeId, setSelectedThemeId] = useState(FINISH_THEMES[0].id);
  const selectedTheme = useMemo(
    () => themeOptions.find((theme) => theme.id === selectedThemeId) || themeOptions[0] || FINISH_THEMES[0],
    [themeOptions, selectedThemeId],
  );
  const [themeQuery, setThemeQuery] = useState("");
  const [themePage, setThemePage] = useState(1);
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "text-copied" | "sharing">("idle");

  const filteredThemes = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    if (!q) return themeOptions;
    return themeOptions.filter((theme) => theme.label.toLowerCase().includes(q) || theme.id.toLowerCase().includes(q));
  }, [themeOptions, themeQuery]);

  const totalThemePages = Math.max(1, Math.ceil(filteredThemes.length / THEME_PAGE_SIZE));
  const currentThemePage = Math.min(themePage, totalThemePages);

  const displayedThemes = useMemo(() => {
    const start = (currentThemePage - 1) * THEME_PAGE_SIZE;
    return filteredThemes.slice(start, start + THEME_PAGE_SIZE);
  }, [filteredThemes, currentThemePage, THEME_PAGE_SIZE]);

  const finishData = {
    playerName, finishLabel: bestFinish.label, eventName: bestFinish.eventName,
    eventDate: bestFinish.eventDate, totalMatches, winRate, topHero,
  };

  async function handleCopy() {
    const url = buildBestFinishUrl(window.location.origin, playerName, bestFinish.label, bestFinish.eventName, bestFinish.eventDate, totalMatches, winRate, topHero);
    const shareText = `${playerName} — ${bestFinish.label} at ${bestFinish.eventName}\n${url}`;

    logActivity("bestfinish_share");
    setShareStatus("sharing");
    const result = await copyCardImage(cardRef.current, {
      backgroundColor: selectedTheme.bg, fileName: "best-finish.png",
      shareTitle: "FaB Stats — Best Finish", shareText, fallbackText: url,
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
    logActivity("bestfinish_share");
    setShareStatus("sharing");
    await downloadCardImage(cardRef.current, { backgroundColor: selectedTheme.bg, fileName: "best-finish.png" });
    setShareStatus("idle");
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-fab-surface border border-fab-border rounded-xl max-w-lg w-full mx-4 overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Modal header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-fab-border">
          <h3 className="text-sm font-semibold text-fab-text">Share Best Finish</h3>
          <button onClick={onClose} aria-label="Close" className="-m-2 rounded-md p-2.5 text-fab-muted hover:text-fab-text transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Card preview */}
        <div className="px-4 pt-3 pb-2 sm:p-4">
          <CardPreview ref={cardRef}>
            <BestFinishCard data={finishData} theme={selectedTheme} />
          </CardPreview>
        </div>

        {/* Theme picker */}
        <div className="px-4 pb-2 sm:pb-3">
          <p className="text-[10px] text-fab-muted uppercase tracking-wider font-medium mb-1.5 sm:mb-2">Theme</p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={themeQuery}
              onChange={(e) => {
                setThemeQuery(e.target.value);
                setThemePage(1);
              }}
              placeholder="Search backgrounds..."
              className="col-span-3 sm:col-span-4 bg-fab-surface border border-fab-border text-fab-text text-xs rounded px-2 py-1.5 focus:outline-none focus:border-fab-gold"
            />
            {displayedThemes.map((theme) => (
              <button
                key={theme.id}
                onClick={() => setSelectedThemeId(theme.id)}
                className={`rounded-lg p-2 text-center transition-all border ${
                  selectedTheme.id === theme.id
                    ? "border-fab-gold ring-1 ring-fab-gold/30"
                    : "border-fab-border hover:border-fab-muted"
                }`}
              >
                <div className="h-12 rounded-md overflow-hidden border border-white/10 mb-1.5 relative bg-fab-bg/70">
                  {theme.backgroundImage ? (
                    <>
                      <img
                        src={buildOptimizedImageUrl(theme.backgroundImage, 360, 48)}
                        alt=""
                        className="absolute inset-0 w-full h-full object-contain"
                        style={{ objectPosition: "center center" }}
                        loading="lazy"
                        decoding="async"
                        fetchPriority="low"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      <div className="absolute inset-0" style={{ backgroundColor: `${theme.surface}99` }} />
                    </>
                  ) : (
                    <div
                      className="absolute inset-0"
                      style={{ background: `linear-gradient(135deg, ${theme.bg}, ${theme.surface})` }}
                    />
                  )}
                  <div
                    className="absolute top-0 left-0 right-0 h-0.5"
                    style={{ backgroundColor: theme.accent }}
                  />
                </div>
                <p className="text-[10px] text-fab-muted">{theme.label}</p>
              </button>
            ))}
            {filteredThemes.length > THEME_PAGE_SIZE && (
              <div className="col-span-3 sm:col-span-4 flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setThemePage((prev) => Math.max(1, prev - 1))}
                  disabled={currentThemePage <= 1}
                  className="text-xs px-2 py-1 rounded border border-fab-border text-fab-muted disabled:opacity-40 disabled:cursor-not-allowed hover:text-fab-text"
                >
                  Prev
                </button>
                <span className="text-[10px] text-fab-dim">Page {currentThemePage} / {totalThemePages}</span>
                <button
                  type="button"
                  onClick={() => setThemePage((prev) => Math.min(totalThemePages, prev + 1))}
                  disabled={currentThemePage >= totalThemePages}
                  className="text-xs px-2 py-1 rounded border border-fab-border text-fab-muted disabled:opacity-40 disabled:cursor-not-allowed hover:text-fab-text"
                >
                  Next
                </button>
              </div>
            )}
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
