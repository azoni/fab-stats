"use client";
import { useRef, useState } from "react";
import { VISIBLE_GAMES as GAMES } from "@/lib/games";
import { copyCardImage, downloadCardImage } from "@/lib/share-image";
import { getTodayDateStr } from "@/lib/games/date";
import { resultOf } from "@/lib/games/saved";

interface GameResult {
  slug: string;
  label: string;
  color: string;
  won: boolean;
  detail: string; // e.g. "7/10", "1 mistake", "3 lives left"
}

function loadResults(day: string): GameResult[] {
  return GAMES.flatMap(({ slug, label, color }) => {
    const result = resultOf(slug, day);
    return result ? [{ slug, label, color, won: result.won, detail: result.text }] : [];
  });
}

function buildShareText(results: GameResult[], dateStr: string, streak: number): string {
  const wins = results.filter((r) => r.won).length;
  const lines = results.map((r) => `${r.won ? "✅" : "❌"} ${r.label} — ${r.detail}`);
  const streakLine = streak > 1 ? `\n🔥 ${streak}-day streak` : "";
  return `FaB Stats Daily Games ${dateStr}\n${wins}/${results.length} won${streakLine}\n\n${lines.join("\n")}\n\nfabstats.net/games`;
}

export function AllGamesShareCard({ onClose, streak }: { onClose: () => void; streak: number }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "downloaded">("idle");
  // The day on which the window was opened, also past midnight UTC
  const [dateStr] = useState(getTodayDateStr);
  const results = loadResults(dateStr);

  const wins = results.filter((r) => r.won).length;
  const allWon = wins === results.length && results.length > 0;

  async function handleCopy() {
    const text = buildShareText(results, dateStr, streak);
    const result = await copyCardImage(cardRef.current, {
      backgroundColor: "#0e0c08",
      fileName: `daily-games-${dateStr}.png`,
      shareTitle: `FaB Daily Games ${dateStr}`,
      shareText: `FaB Daily Games ${dateStr} — ${wins}/${results.length} won`,
      fallbackText: text,
    });
    if (result !== "failed") {
      setStatus("copied");
      setTimeout(() => setStatus("idle"), 2000);
    }
  }

  async function handleDownload() {
    if (cardRef.current) {
      await downloadCardImage(cardRef.current, {
        backgroundColor: "#0e0c08",
        fileName: `daily-games-${dateStr}.png`,
      });
    }
    setStatus("downloaded");
    setTimeout(() => setStatus("idle"), 2000);
  }

  if (results.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="bg-fab-surface border border-fab-border rounded-xl p-4 max-w-sm w-full space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div ref={cardRef} className="bg-[#0e0c08] rounded-lg p-5 space-y-4">
          {/* Header */}
          <div className="text-center">
            <p className="text-sm font-bold text-fab-text">Daily Games</p>
            <p className="text-[10px] text-fab-dim">{dateStr}</p>
            <p className={`text-lg font-bold mt-1 ${allWon ? "text-fab-win" : wins > 0 ? "text-fab-gold" : "text-fab-loss"}`}>
              {wins}/{results.length} {allWon ? "Perfect!" : "Won"}
            </p>
            {streak > 1 && (
              <p className="text-[10px] font-semibold text-fab-gold">🔥 {streak}-day streak</p>
            )}
          </div>

          {/* Game results grid */}
          <div className="space-y-1.5">
            {results.map((r) => (
              <div key={r.slug} className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-white/[0.03]">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${r.won ? "bg-fab-win/20 text-fab-win" : "bg-fab-loss/20 text-fab-loss"}`}>
                  {r.won ? "✓" : "✗"}
                </div>
                <span className={`text-xs font-medium flex-1 ${r.color}`}>{r.label}</span>
                <span className="text-[11px] text-fab-dim font-mono">{r.detail}</span>
              </div>
            ))}
          </div>

          {/* Unplayed count */}
          {results.length < GAMES.length && (
            <p className="text-center text-[9px] text-fab-dim">
              {GAMES.length - results.length} game{GAMES.length - results.length !== 1 ? "s" : ""} not yet played
            </p>
          )}

          <p className="text-center text-[8px] text-fab-dim">fabstats.net/games</p>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2">
          <button onClick={handleCopy} className="flex-1 px-3 py-2 bg-fab-gold/15 text-fab-gold text-xs font-medium rounded-lg hover:bg-fab-gold/25 transition-colors">
            {status === "copied" ? "Copied!" : "Copy"}
          </button>
          <button onClick={handleDownload} className="flex-1 px-3 py-2 bg-fab-surface border border-fab-border text-fab-muted text-xs font-medium rounded-lg hover:text-fab-text transition-colors">
            {status === "downloaded" ? "Saved!" : "Download"}
          </button>
        </div>
      </div>
    </div>
  );
}
