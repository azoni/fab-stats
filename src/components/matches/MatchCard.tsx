"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { HeroSelect } from "@/components/heroes/HeroSelect";
import { getHeroByName } from "@/lib/heroes";
import { HeroAvatar } from "@/components/heroes/HeroAvatar";
import { HeroImg } from "@/components/heroes/HeroImg";
import { MatchResult, GameFormat, type MatchRecord, type MatchUpdates } from "@/types";
import { localDate } from "@/lib/constants";
import { lookupGemId, sendHeroCorrectionNotification } from "@/lib/firestore-storage";
import { findLinkedMatch } from "@/lib/match-linking";
import { toast } from "sonner";
import { splitNotes } from "@/lib/match-notes";
import { formatShortLabel, getMatchVenue } from "@/lib/stats";

interface MatchCardProps {
  match: MatchRecord;
  matchOwnerUid?: string;
  enableComments?: boolean;
  obfuscateOpponents?: boolean;
  visibleOpponents?: Set<string>;
  editable?: boolean;
  onUpdateMatch?: (id: string, updates: MatchUpdates) => Promise<void>;
  onDeleteMatch?: (id: string) => Promise<void>;
  missingGemId?: boolean;
}

const resultStyles: Record<string, { bg: string; border: string; text: string; label: string; pill: string }> = {
  [MatchResult.Win]:  { bg: "bg-fab-win/[0.03]",  border: "border-l-fab-win",  text: "text-fab-win",  label: "WIN",  pill: "bg-fab-win/15 text-fab-win" },
  [MatchResult.Loss]: { bg: "bg-fab-loss/[0.03]", border: "border-l-fab-loss", text: "text-fab-loss", label: "LOSS", pill: "bg-fab-loss/15 text-fab-loss" },
  [MatchResult.Draw]: { bg: "bg-fab-draw/[0.03]", border: "border-l-fab-draw", text: "text-fab-draw", label: "DRAW", pill: "bg-fab-draw/15 text-fab-draw" },
  [MatchResult.Bye]:  { bg: "bg-fab-muted/[0.02]", border: "border-l-fab-dim",  text: "text-fab-dim",  label: "BYE",  pill: "bg-fab-muted/10 text-fab-dim" },
};

const playoffBadgeStyles: Record<string, { bg: string; text: string }> = {
  "Finals": { bg: "bg-yellow-500/20", text: "text-yellow-400" },
  "Top 4": { bg: "bg-amber-500/15", text: "text-amber-400" },
  "Top 8": { bg: "bg-orange-500/15", text: "text-orange-400" },
  "Playoff": { bg: "bg-fab-gold/10", text: "text-fab-gold" },
  "Skirmish": { bg: "bg-blue-500/15", text: "text-blue-400" },
};

function getPlayoffBadge(roundInfo: string): { label: string; bg: string; text: string } | null {
  // "Round P2" is the second match of the cut
  const numbered = /^Round (P\d+)$/i.exec(roundInfo);
  if (numbered) return { label: numbered[1], ...playoffBadgeStyles["Playoff"] };
  const style = playoffBadgeStyles[roundInfo];
  return style ? { label: roundInfo, ...style } : null;
}

/** Logged with the form, not imported. Those from before May 2026 have no source, but no round either.
 *  Imported matches keep the name GEM gave: the next import recognises them by it. */
function isLoggedByHand(match: MatchRecord): boolean {
  return match.source === "manual" || (!match.source && !match.opponentGemId && !splitNotes(match.notes).round);
}

/** Compact relative-time label used only for the "edited" tooltip. Avoids
 *  hydration mismatches by being called at render time on already-loaded
 *  data (no SSR-time computation). */
function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "recently";
  const diffMs = Date.now() - then;
  const sec = Math.round(diffMs / 1000);
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? "" : "s"} ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day} day${day === 1 ? "" : "s"} ago`;
  const mo = Math.round(day / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? "" : "s"} ago`;
  const yr = Math.round(mo / 12);
  return `${yr} year${yr === 1 ? "" : "s"} ago`;
}

export function MatchCard({ match, matchOwnerUid, enableComments = false, obfuscateOpponents = false, visibleOpponents, editable = false, onUpdateMatch, onDeleteMatch, missingGemId }: MatchCardProps) {
  const { user, profile } = useAuth();
  const [showNotes, setShowNotes] = useState(false);
  const [noteText, setNoteText] = useState(match.matchNotes || "");
  const [savingNote, setSavingNote] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(false);
  const [editHero, setEditHero] = useState(match.heroPlayed || "");
  const [editOppHero, setEditOppHero] = useState(match.opponentHero || "");
  const [editOppName, setEditOppName] = useState(match.opponentName || "");
  const [editResult, setEditResult] = useState<MatchResult>(match.result);
  const [editWinCondition, setEditWinCondition] = useState<MatchRecord["winCondition"]>(match.winCondition);
  const [editGoingFirst, setEditGoingFirst] = useState<boolean | undefined>(match.goingFirst);
  const [editFormat, setEditFormat] = useState<GameFormat>(match.format);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showGemNudge, setShowGemNudge] = useState(false);
  const [suggestingHero, setSuggestingHero] = useState(false);
  const [suggestedHeroValue, setSuggestedHeroValue] = useState("");
  const [sendingCorrection, setSendingCorrection] = useState(false);
  const [correctionSent, setCorrectionSent] = useState(!!match.heroSuggestionSent);

  const canSuggestCorrection = !!(match.opponentGemId && user && matchOwnerUid === user.uid);

  const style = resultStyles[match.result] || resultStyles[MatchResult.Bye];
  const { event: eventName, round: roundInfo } = splitNotes(match.notes);
  const playoffBadge = getPlayoffBadge(roundInfo);

  const hasHero = match.heroPlayed && match.heroPlayed !== "Unknown";
  const hasOppHero = match.opponentHero && match.opponentHero !== "Unknown";
  const heroInfo = hasHero ? getHeroByName(match.heroPlayed!) : null;
  const oppHeroInfo = hasOppHero ? getHeroByName(match.opponentHero!) : null;
  const hideOpponentName = obfuscateOpponents && !(match.opponentName && visibleOpponents?.has(match.opponentName));
  const opponentDisplayName = hideOpponentName ? "opponent" : match.opponentName || "opponent";
  const canEditName = isLoggedByHand(match) && !hideOpponentName;

  const dateStr = localDate(match.date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const roundBadge = playoffBadge ? (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${playoffBadge.bg} ${playoffBadge.text} shrink-0`}>
      {playoffBadge.label}
    </span>
  ) : roundInfo ? (
    <span className="text-[10px] text-fab-dim shrink-0">({roundInfo})</span>
  ) : null;

  async function handleSaveHeroes() {
    if (!onUpdateMatch) return;
    setSaving(true);
    try {
      const updates: MatchUpdates = {};
      if (canEditName && editOppName.trim() !== (match.opponentName || "")) updates.opponentName = editOppName.trim() || undefined;
      if (editHero !== (match.heroPlayed || "")) updates.heroPlayed = editHero || "Unknown";
      if (editOppHero !== (match.opponentHero || "")) updates.opponentHero = editOppHero || undefined;
      if (editResult !== match.result) updates.result = editResult;
      if (editWinCondition !== match.winCondition) updates.winCondition = editWinCondition || undefined;
      if (editGoingFirst !== match.goingFirst) updates.goingFirst = editGoingFirst;
      if (editFormat !== match.format) updates.format = editFormat;
      if (Object.keys(updates).length > 0) {
        // Stamp the edit timestamp so the UI can show a transparency badge.
        updates.editedAt = new Date().toISOString();
        await onUpdateMatch(match.id, updates);
        if (missingGemId && updates.heroPlayed) setShowGemNudge(true);
      }
      setEditing(false);
    } catch {
      toast.error("That didn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMatch() {
    if (!onDeleteMatch) return;
    const summary = match.opponentName ? `your ${match.result} vs ${match.opponentName}` : `this ${match.result}`;
    if (!confirm(`Delete ${summary}? ${user ? "You can restore it in Settings for 30 days." : "This can't be undone."}`)) return;
    setDeleting(true);
    try {
      await onDeleteMatch(match.id);
      // The parent will re-fetch / remove the row from the list; nothing else to do here.
    } catch {
      toast.error("Failed to delete match.");
    } finally {
      setDeleting(false);
    }
  }

  async function saveNote(text: string) {
    if (!onUpdateMatch) return;
    setSavingNote(true);
    try {
      await onUpdateMatch(match.id, { matchNotes: text || undefined });
      setNoteText(text);
      setShowNotes(false);
    } catch {
      toast.error("That didn't save. Please try again.");
    }
    setSavingNote(false);
  }

  function startEditing() {
    setEditHero(match.heroPlayed || "");
    setEditOppHero(match.opponentHero || "");
    setEditOppName(match.opponentName || "");
    setEditResult(match.result);
    setEditWinCondition(match.winCondition);
    setEditGoingFirst(match.goingFirst);
    setEditFormat(match.format);
    setEditing(true);
  }

  async function handleSendCorrection() {
    if (!user || !profile || !match.opponentGemId || !suggestedHeroValue) return;
    setSendingCorrection(true);
    try {
      // Find the linked match on opponent's side
      const opponentUserId = await lookupGemId(match.opponentGemId);
      const linked = opponentUserId ? await findLinkedMatch(opponentUserId, match) : undefined;
      if (!opponentUserId || !linked) {
        toast.error("Can't send this: they haven't logged the match, or their profile isn't public.");
        return;
      }

      const summary = [eventName, roundInfo, dateStr].filter(Boolean).join(", ");
      await sendHeroCorrectionNotification(
        opponentUserId,
        user.uid,
        profile.displayName || "A player",
        linked.id,
        suggestedHeroValue,
        summary,
      );
      if (onUpdateMatch) {
        await onUpdateMatch(match.id, { heroSuggestionSent: suggestedHeroValue });
      }
      setCorrectionSent(true);
      setSuggestingHero(false);
      setSuggestedHeroValue("");
      toast.success(`Suggestion sent to ${opponentDisplayName}`);
    } catch {
      toast.error("That didn't work. Please try again.");
    } finally {
      setSendingCorrection(false);
    }
  }

  return (
    <div className={`rounded-lg border border-fab-border/40 border-l-[3px] ${style.border} bg-fab-surface/80`}>
      <div className={`${style.bg} rounded-lg`}>
      <div className="px-3 py-2.5">
        {/* Row 1: Result pill + Opponent + Playoff badge + Hero icons (desktop) */}
        <div className="flex items-center gap-2">
          {/* Result pill */}
          <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${style.pill}`}>
            {style.label}
          </span>

          {/* Opponent */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
            {match.opponentName ? (
              <>
                <span className="text-fab-dim text-xs">vs</span>
                {hideOpponentName ? (
                  <span className="font-semibold text-fab-dim text-sm">Opponent</span>
                ) : (
                  <Link
                    href={`/search?q=${encodeURIComponent(match.opponentName)}`}
                    prefetch={false}
                    className="font-semibold text-fab-text text-sm hover:text-fab-gold transition-colors truncate"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {match.opponentName}
                  </Link>
                )}
              </>
            ) : (
              <span className="text-fab-dim text-sm">Match</span>
            )}
            {roundBadge}
          </div>

          {/* Hero matchup — desktop */}
          {(hasHero || hasOppHero) && !editing && (
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              {hasHero && heroInfo && (
                <span className="flex items-center gap-1">
                  <HeroImg name={match.heroPlayed!} size="sm" />
                  <HeroAvatar heroName={match.heroPlayed!} heroClass={heroInfo.classes[0]} size="sm" />
                </span>
              )}
              {hasHero && hasOppHero && (
                <span className="text-[10px] text-fab-dim">vs</span>
              )}
              {hasOppHero && oppHeroInfo && (
                <span className="flex items-center gap-1">
                  <HeroImg name={match.opponentHero!} size="sm" />
                  <HeroAvatar heroName={match.opponentHero!} heroClass={oppHeroInfo.classes[0]} size="sm" />
                </span>
              )}
              {editable && onUpdateMatch && (
                <button onClick={startEditing} className="ml-0.5 text-fab-dim hover:text-fab-gold transition-colors" title="Edit match" aria-label="Edit match">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Row 2 (mobile only): Hero matchup with names */}
        {(hasHero || hasOppHero) && !editing && (
          <div className="flex sm:hidden items-center gap-1.5 mt-1">
            {hasHero && heroInfo && (
              <span className="flex items-center gap-1">
                <HeroImg name={match.heroPlayed!} size="sm" />
                <HeroAvatar heroName={match.heroPlayed!} heroClass={heroInfo.classes[0]} size="sm" />
              </span>
            )}
            {hasHero && hasOppHero && (
              <span className="text-xs text-fab-dim">vs</span>
            )}
            {hasOppHero && oppHeroInfo && (
              <span className="flex items-center gap-1">
                <HeroImg name={match.opponentHero!} size="sm" />
                <HeroAvatar heroName={match.opponentHero!} heroClass={oppHeroInfo.classes[0]} size="sm" />
              </span>
            )}
            {editable && onUpdateMatch && (
              <button onClick={startEditing} className="ml-1 text-fab-dim hover:text-fab-gold transition-colors" title="Edit match" aria-label="Edit match">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* Missing opponent hero — edit prompt */}
        {hasHero && !hasOppHero && !editing && editable && onUpdateMatch && (
          <button onClick={startEditing} className="flex items-center gap-1 mt-1 text-xs text-fab-dim hover:text-fab-gold transition-colors">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            vs hero
          </button>
        )}

        {/* No hero set at all — edit prompt */}
        {!hasHero && !hasOppHero && !editing && editable && onUpdateMatch && (
          <button onClick={startEditing} className="flex items-center gap-1 mt-1 text-xs text-fab-dim hover:text-fab-gold transition-colors">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Set hero
          </button>
        )}

        {showGemNudge && !editing && (
          <p className="text-xs text-fab-muted mt-1">
            Hero saved! <Link href="/settings" className="text-fab-gold hover:underline">Add your GEM ID in Settings</Link> to share hero data with opponents automatically.
          </p>
        )}

        {/* Suggest hero correction for linked opponent */}
        {canSuggestCorrection && !editing && !suggestingHero && !correctionSent && (
          <button onClick={() => setSuggestingHero(true)} className="flex items-center gap-1 mt-1 text-xs text-fab-dim hover:text-fab-gold transition-colors">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            Suggest hero correction
          </button>
        )}
        {correctionSent && (
          <p className="text-xs text-fab-dim mt-1">Suggested: {match.heroSuggestionSent || "hero correction sent"}</p>
        )}

        {/* Meta row: event, venue, date, format */}
        <div className="flex items-center gap-2 mt-1.5 text-xs flex-wrap">
          <div className="flex items-center gap-2 flex-1 min-w-0 text-fab-muted">
            {eventName && <span className="truncate">{eventName}</span>}
            {getMatchVenue(match) !== "Unknown" && (
              <span className="text-fab-dim truncate">{getMatchVenue(match)}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {match.editedAt && (
              <span
                className="text-fab-dim/70"
                title={`Edited ${formatRelativeTime(match.editedAt)}`}
                aria-label={`This match was edited ${formatRelativeTime(match.editedAt)}`}
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </span>
            )}
            <span className="text-fab-dim">{dateStr}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded border border-fab-border/50 text-fab-dim">
              <span className="sm:hidden">{formatShortLabel(match.format)}</span>
              <span className="max-sm:hidden">{match.format}</span>
            </span>
          </div>
        </div>

        {/* Win condition + going first pills */}
        {(match.winCondition || match.goingFirst !== undefined) && !editing && (
          <div className="flex items-center gap-1.5 mt-1.5">
            {match.goingFirst !== undefined && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${match.goingFirst ? "bg-blue-500/15 text-blue-400" : "bg-purple-500/15 text-purple-400"}`}>
                {match.goingFirst ? "First" : "Second"}
              </span>
            )}
            {match.winCondition && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-fab-muted/10 text-fab-muted capitalize">
                {match.winCondition === "other" ? "Other" : match.winCondition}
              </span>
            )}
          </div>
        )}

        {/* Notes toggle + inline preview */}
        {matchOwnerUid && (
          <div className="mt-1.5">
            {match.matchNotes && !showNotes && (
              <button
                onClick={() => setShowNotes(true)}
                className="text-xs text-fab-muted italic truncate max-w-full text-left hover:text-fab-text transition-colors"
              >
                {match.matchNotes.length > 80 ? match.matchNotes.slice(0, 80) + "..." : match.matchNotes}
              </button>
            )}
            {!match.matchNotes && !showNotes && onUpdateMatch && (
              <button
                onClick={() => setShowNotes(true)}
                className="flex items-center gap-1 text-xs text-fab-dim hover:text-fab-gold transition-colors"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Add note
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline hero edit */}
      {editing && (
        <div className="px-3 pb-3 pt-2 border-t border-fab-border/30 space-y-2">
          {/* Result selector — flip the match outcome. Useful for cases like
              conceding for tix, TO double-loss, or being paired after dropping. */}
          <div>
            <label className="text-[11px] text-fab-dim mb-1 block">Result</label>
            <div className="flex gap-1">
              {([
                { value: MatchResult.Win, label: "Win", cls: "bg-fab-win/20 text-fab-win ring-1 ring-fab-win/40" },
                { value: MatchResult.Loss, label: "Loss", cls: "bg-fab-loss/20 text-fab-loss ring-1 ring-fab-loss/40" },
                { value: MatchResult.Draw, label: "Draw", cls: "bg-fab-draw/20 text-fab-draw ring-1 ring-fab-draw/40" },
                { value: MatchResult.Bye, label: "Bye", cls: "bg-fab-muted/15 text-fab-dim ring-1 ring-fab-border" },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setEditResult(opt.value)}
                  className={`flex-1 px-2 py-1 rounded text-[11px] font-bold uppercase tracking-wide transition-colors ${
                    editResult === opt.value
                      ? opt.cls
                      : "bg-fab-bg text-fab-dim border border-fab-border/50 hover:text-fab-text"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {canEditName && (
            <div>
              <label className="text-[11px] text-fab-dim mb-1 block" htmlFor={`opponent-${match.id}`}>Opponent Name</label>
              <input
                id={`opponent-${match.id}`}
                type="text"
                value={editOppName}
                onChange={(e) => setEditOppName(e.target.value)}
                maxLength={100}
                className="w-full bg-fab-bg border border-fab-border/50 rounded px-2 py-1 text-xs text-fab-text focus:outline-none focus:border-fab-gold"
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <HeroSelect value={editHero} onChange={setEditHero} label="Your Hero" format={editFormat} />
            <HeroSelect value={editOppHero} onChange={setEditOppHero} label="Opponent's Hero" format={editFormat} />
          </div>
          {/* Format — the whole event is imported with one guessed format, so fix a
              mis-labeled round here (e.g. draft rounds inside a national tagged CC). */}
          <div>
            <label className="text-[11px] text-fab-dim mb-1 block">Format</label>
            <select
              value={editFormat}
              onChange={(e) => setEditFormat(e.target.value as GameFormat)}
              className="w-full bg-fab-bg border border-fab-border/50 rounded px-2 py-1 text-xs text-fab-text focus:outline-none focus:border-fab-gold"
            >
              {Object.values(GameFormat).map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          {/* Win condition + going first */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-fab-dim mb-1 block">Turn Order</label>
              <div className="flex gap-1">
                {([
                  { value: true, label: "First" },
                  { value: false, label: "Second" },
                  { value: undefined, label: "N/A" },
                ] as const).map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setEditGoingFirst(opt.value as boolean | undefined)}
                    className={`flex-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      editGoingFirst === opt.value
                        ? opt.value === true ? "bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/40"
                          : opt.value === false ? "bg-purple-500/20 text-purple-400 ring-1 ring-purple-500/40"
                          : "bg-fab-surface text-fab-text ring-1 ring-fab-border"
                        : "bg-fab-bg text-fab-dim border border-fab-border/50 hover:text-fab-text"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[11px] text-fab-dim mb-1 block">Win Condition</label>
              <select
                value={editWinCondition || ""}
                onChange={(e) => setEditWinCondition((e.target.value || undefined) as MatchRecord["winCondition"])}
                className="w-full bg-fab-bg border border-fab-border/50 rounded px-2 py-1 text-xs text-fab-text focus:outline-none focus:border-fab-gold"
              >
                <option value="">Not set</option>
                <option value="damage">Damage</option>
                <option value="fatigue">Fatigue</option>
                <option value="concession">Concession</option>
                <option value="time">Time</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveHeroes}
              disabled={saving || deleting}
              className="px-3 py-1 rounded text-xs font-medium bg-fab-gold text-fab-bg hover:bg-fab-gold-light disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={() => setEditing(false)}
              disabled={saving || deleting}
              className="px-3 py-1 rounded text-xs font-medium text-fab-muted hover:text-fab-text transition-colors"
            >
              Cancel
            </button>
            {onDeleteMatch && (
              <button
                onClick={handleDeleteMatch}
                disabled={saving || deleting}
                className="ml-auto px-3 py-1 rounded text-xs font-medium text-fab-loss/70 hover:text-fab-loss hover:bg-fab-loss/10 disabled:opacity-50 transition-colors"
                title="Permanently delete this match"
              >
                {deleting ? "Deleting..." : "Delete match"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Inline hero correction suggestion */}
      {suggestingHero && (
        <div className="px-3 pb-3 pt-2 border-t border-fab-border/30 space-y-2">
          <p className="text-xs text-fab-muted">
            What hero did <span className="text-fab-text font-medium">{hideOpponentName ? "your opponent" : match.opponentName || "your opponent"}</span> play?
          </p>
          <p className="text-[11px] text-fab-dim">
            This will send {hideOpponentName ? "them" : match.opponentName || "them"} a notification suggesting what hero they played.
          </p>
          <HeroSelect value={suggestedHeroValue} onChange={setSuggestedHeroValue} label="Suggested hero" format={match.format} />
          <div className="flex items-center gap-2">
            <button
              onClick={handleSendCorrection}
              disabled={sendingCorrection || !suggestedHeroValue}
              className="px-3 py-1 rounded text-xs font-medium bg-fab-gold text-fab-bg hover:bg-fab-gold-light disabled:opacity-50 transition-colors"
            >
              {sendingCorrection ? "Sending..." : "Send suggestion"}
            </button>
            <button
              onClick={() => { setSuggestingHero(false); setSuggestedHeroValue(""); }}
              disabled={sendingCorrection}
              className="px-3 py-1 rounded text-xs font-medium text-fab-muted hover:text-fab-text transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Notes editor */}
      {showNotes && matchOwnerUid && (
        <div className="px-3 pb-3 pt-1 border-t border-fab-border/20">
          {onUpdateMatch ? (
            <div className="space-y-1.5">
              <textarea
                ref={noteRef}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a note about this match..."
                rows={2}
                maxLength={2000}
                className="w-full bg-fab-bg border border-fab-border rounded-md px-2.5 py-1.5 text-xs text-fab-text placeholder:text-fab-dim focus:outline-none focus:border-fab-gold resize-none"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const trimmed = noteText.trim();
                    if (trimmed === (match.matchNotes || "")) setShowNotes(false);
                    else saveNote(trimmed);
                  }}
                  disabled={savingNote}
                  className="px-2.5 py-1 rounded text-[11px] font-medium bg-fab-gold text-fab-bg hover:bg-fab-gold-light disabled:opacity-50 transition-colors"
                >
                  {savingNote ? "Saving..." : "Save"}
                </button>
                <button
                  onClick={() => { setNoteText(match.matchNotes || ""); setShowNotes(false); }}
                  disabled={savingNote}
                  className="px-2.5 py-1 rounded text-[11px] font-medium text-fab-muted hover:text-fab-text transition-colors"
                >
                  Cancel
                </button>
                {match.matchNotes && (
                  <button
                    onClick={() => saveNote("")}
                    disabled={savingNote}
                    className="ml-auto px-2.5 py-1 rounded text-[11px] font-medium text-fab-loss/70 hover:text-fab-loss transition-colors"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-fab-muted italic">
              {match.matchNotes || "No notes"}
            </div>
          )}
        </div>
      )}
    </div>
    </div>
  );
}
