"use client";
import { useState, useMemo, memo } from "react";
import Link from "next/link";
import { MatchResult, type EventStats } from "@/types";
import { computePlayoffFinishes, dateMs } from "@/lib/stats";
import { HeroImg } from "@/components/heroes/HeroImg";
import { EventShareModal } from "@/components/events/EventShareCard";
import { splitNotes } from "@/lib/match-notes";

const EVENT_TYPE_COLORS: Record<string, string> = {
  Armory: "text-amber-400/70 bg-amber-400/10 border-amber-400/20",
  Skirmish: "text-teal-400/70 bg-teal-400/10 border-teal-400/20",
  Battlegrounds: "text-emerald-400/70 bg-emerald-400/10 border-emerald-400/20",
  "Battle Hardened": "text-orange-400/70 bg-orange-400/10 border-orange-400/20",
  "The Calling": "text-blue-400/70 bg-blue-400/10 border-blue-400/20",
  Nationals: "text-red-400/70 bg-red-400/10 border-red-400/20",
  "Pro Tour": "text-purple-400/70 bg-purple-400/10 border-purple-400/20",
  Worlds: "text-yellow-400/70 bg-yellow-400/10 border-yellow-400/20",
  Practice: "text-fab-muted bg-fab-bg border-fab-border",
};

const RESULT_COLORS: Record<string, string> = {
  [MatchResult.Win]: "text-fab-win",
  [MatchResult.Loss]: "text-fab-loss",
  [MatchResult.Draw]: "text-fab-draw",
  [MatchResult.Bye]: "text-fab-dim",
};

const RESULT_LABELS: Record<string, string> = {
  [MatchResult.Win]: "W",
  [MatchResult.Loss]: "L",
  [MatchResult.Draw]: "D",
  [MatchResult.Bye]: "B",
};

const PLACEMENT_BADGE: Record<string, { text: string; color: string }> = {
  champion: { text: "Champion", color: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20" },
  finalist: { text: "Finalist", color: "text-gray-300 bg-gray-300/10 border-gray-400/20" },
  top4: { text: "Top 4", color: "text-amber-500 bg-amber-500/10 border-amber-500/20" },
  top8: { text: "Top 8", color: "text-blue-400 bg-blue-400/10 border-blue-400/20" },
};

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const RecentEvents = memo(function RecentEvents({ eventStats, playerName }: { eventStats: EventStats[]; playerName?: string }) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [shareEvent, setShareEvent] = useState<EventStats | null>(null);

  // Build placement lookup: "eventName::eventDate" → finish type. Memoized —
  // this ran a full playoff pass on every expand/collapse click.
  const placementMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of computePlayoffFinishes(eventStats)) {
      map.set(`${f.eventName}::${f.eventDate}`, f.type);
    }
    return map;
  }, [eventStats]);

  const recent = useMemo(
    () => [...eventStats].sort((a, b) => dateMs(b.eventDate) - dateMs(a.eventDate)).slice(0, 5),
    [eventStats],
  );

  if (recent.length === 0) return null;

  return (
    <div className="bg-fab-surface border border-fab-border rounded-lg overflow-hidden relative">
      {/* Header */}
      <Link href="/events" className="flex items-center justify-between px-4 py-3 border-b border-fab-border/50 hover:bg-fab-surface-hover transition-colors">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400/80">Event History</p>
          <p className="mt-0.5 text-base font-bold tracking-tight text-fab-text">Recent Events</p>
        </div>
        <span className="text-xs font-semibold text-fab-gold border border-fab-gold/30 hover:bg-fab-gold/10 hover:border-fab-gold/50 px-2.5 py-1 rounded-md transition-colors">
          View all events &rarr;
        </span>
      </Link>

      {/* Event rows */}
      <div className="space-y-1 p-3">
        {recent.map((ev) => {
          const key = `${ev.eventName}-${ev.eventDate}`;
          const isExpanded = expandedKey === key;
          const typeColor = EVENT_TYPE_COLORS[ev.eventType || ""] || "text-fab-dim bg-fab-bg border-fab-border";
          return (
            <div key={key}>
              <button
                onClick={() => setExpandedKey(isExpanded ? null : key)}
                className="w-full flex items-center gap-3 py-2.5 px-3 rounded-lg hover:bg-fab-bg/50 transition-colors text-left"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-fab-text truncate">{ev.eventName}</p>
                    {(() => {
                      const badge = PLACEMENT_BADGE[placementMap.get(`${ev.eventName}::${ev.eventDate}`) || ""];
                      return badge ? (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${badge.color}`}>
                          {badge.text}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    {ev.eventType && (
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${typeColor}`}>
                        {ev.eventType}
                      </span>
                    )}
                    {ev.format && (
                      <span className="text-[10px] text-fab-dim px-1.5 py-0.5 rounded bg-fab-bg border border-fab-border">
                        {ev.format === "Classic Constructed" ? "CC" : ev.format}
                      </span>
                    )}
                    {(() => {
                      const hero = ev.matches.find(m => m.heroPlayed && m.heroPlayed !== "Unknown")?.heroPlayed;
                      return hero ? <><HeroImg name={hero} size="sm" /><span className="text-xs text-fab-muted truncate">{hero.split(",")[0]}</span></> : null;
                    })()}
                    <span className="text-xs text-fab-dim">{formatDate(ev.eventDate)}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 flex items-center gap-2">
                  <div>
                    <p className="text-sm font-bold tabular-nums">
                      <span className="text-fab-win">{ev.wins}</span>
                      <span className="text-fab-dim">-</span>
                      <span className="text-fab-loss">{ev.losses}</span>
                      {ev.draws > 0 && (
                        <>
                          <span className="text-fab-dim">-</span>
                          <span className="text-fab-draw">{ev.draws}</span>
                        </>
                      )}
                    </p>
                    <p className={`text-xs font-bold ${ev.winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                      {ev.winRate.toFixed(0)}%
                    </p>
                  </div>
                  <svg className={`w-3.5 h-3.5 text-fab-dim transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>

              {/* Expanded match details */}
              {isExpanded && (
                <div className="mt-1 mb-2 mx-1 rounded-md border border-fab-border/50 bg-fab-bg/30 overflow-hidden">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-fab-dim border-b border-fab-border/30">
                        <th className="text-left px-2.5 py-1.5 font-medium w-10">Rd</th>
                        <th className="text-left px-2.5 py-1.5 font-medium">Opponent</th>
                        <th className="text-right px-2.5 py-1.5 font-medium w-10">Res</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ev.matches.map((match, i) => {
                        const roundInfo = splitNotes(match.notes).round;
                        const roundMatch = roundInfo.match(/Round\s+P?(\d+)/i);
                        const round = roundMatch ? roundMatch[1] : `${i + 1}`;
                        const isPlayoff = roundInfo && (/^(Top 8|Top 4|Finals|Playoff|Skirmish)$/.test(roundInfo) || /^Round P/i.test(roundInfo));
                        return (
                          <tr
                            key={match.id}
                            className={`border-t border-fab-border/20 ${match.opponentName ? "cursor-pointer hover:bg-fab-bg/50 transition-colors" : ""}`}
                            onClick={() => { if (match.opponentName) window.location.href = `/opponents?q=${encodeURIComponent(match.opponentName)}`; }}
                          >
                            <td className="px-2.5 py-1.5">
                              {isPlayoff ? (
                                <span className={`text-[10px] font-bold px-1 py-0.5 rounded ${
                                  roundInfo === "Finals" ? "bg-yellow-500/20 text-yellow-400" :
                                  roundInfo === "Top 4" ? "bg-amber-500/15 text-amber-400" :
                                  roundInfo === "Top 8" ? "bg-orange-500/15 text-orange-400" :
                                  "bg-orange-500/15 text-orange-400"
                                }`}>{/^Round P/i.test(roundInfo) ? `P${round}` : roundInfo}</span>
                              ) : (
                                <span className="text-fab-dim">{round}</span>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 text-fab-text truncate max-w-0">
                              <span className="block truncate">{match.opponentName || <span className="text-fab-dim">Unknown</span>}</span>
                              {match.opponentHero && match.opponentHero !== "Unknown" && (
                                <span className="flex items-center gap-1 mt-0.5">
                                  <HeroImg name={match.opponentHero} size="sm" />
                                  <span className="text-[10px] text-fab-dim truncate">{match.opponentHero.split(",")[0]}</span>
                                </span>
                              )}
                            </td>
                            <td className={`px-2.5 py-1.5 text-right font-bold ${RESULT_COLORS[match.result]}`}>
                              {RESULT_LABELS[match.result]}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {/* Share button */}
                  {playerName && (
                    <div className="px-2.5 py-2 border-t border-fab-border/30 flex justify-end">
                      <button
                        onClick={() => setShareEvent(ev)}
                        className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium text-fab-dim hover:text-fab-gold hover:bg-fab-gold/5 transition-colors"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                        Share
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Share modal */}
      {shareEvent && playerName && (
        <EventShareModal
          event={shareEvent}
          playerName={playerName}
          onClose={() => setShareEvent(null)}
        />
      )}
    </div>
  );
});
