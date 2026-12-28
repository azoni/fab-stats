"use client";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase";
import { parseSingleEventPaste } from "@/lib/single-event-import";
import { importMatchesFirestore, getMatchesByUserId } from "@/lib/firestore-storage";
import { importMatchesLocal } from "@/lib/storage";
import { createImportFeedEvent, createPlacementFeedEvent } from "@/lib/feed";
import { detectNewAchievements } from "@/lib/achievement-tracking";
import { evaluateAchievements } from "@/lib/achievements";
import { computeOverallStats, computeHeroStats, computeOpponentStats, computeEventStats, computePlayoffFinishes, hasPlayoffFinish, getEventName } from "@/lib/stats";
import { updateLeaderboardEntry } from "@/lib/leaderboard";
import { computeH2HForUser } from "@/lib/h2h";
import { updateCommunityHeroMatchups } from "@/lib/hero-matchups";
import { trackImportMethod } from "@/lib/analytics";
import { allHeroes } from "@/lib/heroes";
import { normalizeDecklistUrl } from "@/lib/decklist";
import { MatchResult, type MatchRecord } from "@/types";
import { localDate, HERO_REQUIRED_CUTOFF } from "@/lib/constants";
import type { PasteImportEvent } from "@/lib/gem-paste-import";
import { COSMETICS_ENABLED } from "@/lib/cosmetics/flags";
import { reconcileWallet } from "@/lib/cosmetics/wallet-client";
import { splitNotes } from "@/lib/match-notes";

const VALID_HERO_NAMES = allHeroes.map((h) => h.name).sort();

interface QuickEventImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

type Phase = "input" | "review" | "importing" | "complete";
type InputMethod = "paste" | "screenshot";

const resultColors: Record<string, string> = {
  [MatchResult.Win]: "text-fab-win",
  [MatchResult.Loss]: "text-fab-loss",
  [MatchResult.Draw]: "text-fab-draw",
  [MatchResult.Bye]: "text-fab-dim",
};

const resultLabels: Record<string, string> = {
  [MatchResult.Win]: "W",
  [MatchResult.Loss]: "L",
  [MatchResult.Draw]: "D",
  [MatchResult.Bye]: "B",
};

export function QuickEventImportModal({ open, onClose, onImportComplete }: QuickEventImportModalProps) {
  const { user, profile, isGuest } = useAuth();

  const [phase, setPhase] = useState<Phase>("input");
  const [inputMethod, setInputMethod] = useState<InputMethod>("paste");
  const [pasteText, setPasteText] = useState("");
  const [parsedEvent, setParsedEvent] = useState<PasteImportEvent | null>(null);
  const [heroPlayed, setHeroPlayed] = useState("Unknown");
  const [error, setError] = useState("");
  const [importedCount, setImportedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [showHeroWarning, setShowHeroWarning] = useState(false);
  const [confirmSkipHero, setConfirmSkipHero] = useState(false);
  // Also true for "I don't remember"
  const [heroTouched, setHeroTouched] = useState(false);
  const [heroRequiredHard, setHeroRequiredHard] = useState(false);
  const [opponentHeroOverrides, setOpponentHeroOverrides] = useState<Record<number, string>>({});
  const [decklistUrl, setDecklistUrl] = useState("");
  const [decklistError, setDecklistError] = useState("");
  const [decklistWarning, setDecklistWarning] = useState("");

  function handleReset() {
    setPhase("input");
    setPasteText("");
    setParsedEvent(null);
    setHeroPlayed("Unknown");
    setError("");
    setImportedCount(0);
    setSkippedCount(0);
    setCompletedCount(0);
    setImageProcessing(false);
    setDragActive(false);
    setShowHeroWarning(false);
    setConfirmSkipHero(false);
    setHeroTouched(false);
    setHeroRequiredHard(false);
    setOpponentHeroOverrides({});
    setDecklistUrl("");
    setDecklistError("");
    setDecklistWarning("");
  }

  function handleClose() {
    handleReset();
    onClose();
  }

  function handleParse() {
    setError("");
    // Fresh event → drop any decklist entered for a previously parsed event.
    setDecklistUrl(""); setDecklistError(""); setDecklistWarning("");
    if (!pasteText.trim()) {
      setError("Please paste the event text.");
      return;
    }

    const result = parseSingleEventPaste(pasteText);
    if (result.error) {
      setError(result.error);
      return;
    }

    setParsedEvent(result.event);
    if (result.event?.heroPlayed) setHeroPlayed(result.event.heroPlayed);
    setPhase("review");
  }

  async function handleScreenshot(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Please drop an image file.");
      return;
    }

    setError("");
    setImageProcessing(true);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/.netlify/functions/ocr-event", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ image: base64 }),
      });

      if (!res.ok) {
        setError("Failed to process screenshot. Please try pasting the text instead.");
        setImageProcessing(false);
        return;
      }

      const { text } = await res.json();
      const result = parseSingleEventPaste(text);

      if (result.error) {
        setError(result.error);
        setImageProcessing(false);
        return;
      }

      setParsedEvent(result.event);
      if (result.event?.heroPlayed) setHeroPlayed(result.event.heroPlayed);
      setPhase("review");
    } catch {
      setError("Failed to process screenshot. Please try again or use the text paste method.");
    }

    setImageProcessing(false);
  }

  function handleImportClick() {
    if (heroPlayed === "Unknown" && !heroTouched) {
      const eventDate = parsedEvent?.matches[0]?.date || "";
      setShowHeroWarning(true);
      setHeroRequiredHard(eventDate >= HERO_REQUIRED_CUTOFF);
    } else {
      handleImport();
    }
  }

  async function handleImport() {
    if (!parsedEvent || (!user && !isGuest)) return;

    // Validate the optional decklist link — only when this event will actually
    // place (the field is only shown then), so a value left over from a prior
    // parsed event can never be stamped onto a non-placement event. Block only on
    // an unparseable URL; an unrecognized-but-valid host is allowed (soft warning).
    const eventPlaces = hasPlayoffFinish(parsedEvent.matches as MatchRecord[]);
    let decklist: string | undefined;
    if (eventPlaces && decklistUrl.trim()) {
      const norm = normalizeDecklistUrl(decklistUrl);
      if (!norm) {
        setDecklistError("That doesn't look like a valid link — paste the full URL (e.g. https://fabrary.net/decks/...).");
        return;
      }
      decklist = norm.url;
    }

    setPhase("importing");

    // Apply hero + opponent hero overrides (+ the decklist link on every match of
    // the event, so it survives feed regeneration and is editable from Events).
    const matches = parsedEvent.matches.map((m, i) => ({
      ...m,
      heroPlayed: heroPlayed !== "Unknown" ? heroPlayed : m.heroPlayed,
      opponentHero: opponentHeroOverrides[i] || m.opponentHero,
      ...(decklist ? { decklistUrl: decklist } : {}),
    }));

    let count: number;
    let completed: number;
    let toCount: MatchRecord[] = [];
    try {
      if (user) {
        ({ imported: count, completed, toCount } = await importMatchesFirestore(user.uid, matches));
      } else {
        ({ imported: count, completed } = importMatchesLocal(matches));
      }
    } catch (e) {
      console.error("Import failed:", e);
      setError("The import didn't go through. Please check your connection and try again.");
      setPhase("review");
      return;
    }

    setImportedCount(count);
    setSkippedCount(matches.length - count);
    setCompletedCount(completed);
    setPhase("complete");

    // Track import method
    if (count > 0) trackImportMethod("paste", count);

    // Post to feed + update leaderboard (non-blocking)
    if (user && profile && (count > 0 || completed > 0)) {
      const hero = heroPlayed !== "Unknown" ? heroPlayed : undefined;
      const topHeroes = hero ? [hero] : [];
      if (count > 0) createImportFeedEvent(profile, count, topHeroes, "paste").catch(() => {});
      // Mint any coins owed for the new matches (idempotent server grant).
      if (COSMETICS_ENABLED) reconcileWallet().catch(() => {});
      getMatchesByUserId(user.uid)
        .then((allMatches) => {
          updateLeaderboardEntry(profile, allMatches);
          computeH2HForUser(user.uid, allMatches);
          updateCommunityHeroMatchups(user.uid, toCount).catch(() => {});

          // Achievement + placement feed events (non-blocking)
          const importedMatches = parsedEvent?.matches || [];
          const newestDate = Math.max(...importedMatches.map((m) => new Date(m.date).getTime()));
          if (Date.now() - newestDate > 14 * 86400000) return;

          const overall = computeOverallStats(allMatches);
          const heroStats = computeHeroStats(allMatches);
          const oppStats = computeOpponentStats(allMatches);
          const earned = evaluateAchievements(allMatches, overall, heroStats, oppStats);
          detectNewAchievements(user.uid, earned).catch(() => {});

          const eventStats = computeEventStats(allMatches);
          const allFinishes = computePlayoffFinishes(eventStats);
          const eventKey = parsedEvent ? `${parsedEvent.eventName}::${parsedEvent.eventDate}` : "";
          const newFinishes = allFinishes.filter((f) =>
            `${f.eventName}::${f.eventDate}` === eventKey,
          );
          for (const finish of newFinishes) {
            createPlacementFeedEvent(profile, finish, hero, decklist).catch(() => {});
          }
        })
        .catch(() => {});
    }

    onImportComplete();
  }

  if (!open) return null;

  const wins = parsedEvent?.matches.filter((m) => m.result === MatchResult.Win).length ?? 0;
  const losses = parsedEvent?.matches.filter((m) => m.result === MatchResult.Loss).length ?? 0;
  const draws = parsedEvent?.matches.filter((m) => m.result === MatchResult.Draw).length ?? 0;
  const hasPlayoff = parsedEvent?.matches.some((m) => /Round P/i.test(splitNotes(m.notes).round)) ?? false;
  // Show the decklist field whenever this event will produce a placement feed card
  // (broader than hasPlayoff — also catches an undefeated Skirmish champion).
  const willPlace = parsedEvent ? hasPlayoffFinish(parsedEvent.matches as MatchRecord[]) : false;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />
      <div className="relative bg-fab-bg border border-fab-border rounded-xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto">
        <div className="p-5">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-fab-gold">Quick Event Import</h2>
            <button onClick={handleClose} className="text-fab-dim hover:text-fab-text transition-colors">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Input Phase */}
          {phase === "input" && (
            <>
              {/* Tabs */}
              <div className="flex bg-fab-surface border border-fab-border rounded-lg overflow-hidden mb-4">
                <button
                  onClick={() => { setInputMethod("paste"); setError(""); }}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                    inputMethod === "paste" ? "bg-fab-gold/15 text-fab-gold" : "text-fab-muted hover:text-fab-text"
                  }`}
                >
                  Paste Text
                </button>
                <button
                  onClick={() => { setInputMethod("screenshot"); setError(""); }}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                    inputMethod === "screenshot" ? "bg-fab-gold/15 text-fab-gold" : "text-fab-muted hover:text-fab-text"
                  }`}
                >
                  Screenshot
                </button>
              </div>

              {inputMethod === "paste" ? (
                <>
                  <textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="Paste event text from GEM here..."
                    className="w-full h-48 bg-fab-surface border border-fab-border rounded-lg px-3 py-2 text-fab-text text-sm placeholder:text-fab-dim focus:outline-none focus:border-fab-gold resize-none"
                  />
                  <p className="text-xs text-fab-dim mt-2 mb-4">
                    Go to your GEM History, click an event to expand it, select all the text and paste it here.
                  </p>
                </>
              ) : (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files[0];
                    if (file) handleScreenshot(file);
                  }}
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "image/*";
                    input.onchange = () => {
                      const file = input.files?.[0];
                      if (file) handleScreenshot(file);
                    };
                    input.click();
                  }}
                  className={`flex flex-col items-center justify-center h-48 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
                    dragActive
                      ? "border-fab-gold bg-fab-gold/5"
                      : "border-fab-border hover:border-fab-gold/50"
                  }`}
                >
                  {imageProcessing ? (
                    <div className="text-center">
                      <div className="w-8 h-8 border-2 border-fab-gold border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <p className="text-sm text-fab-muted">Processing screenshot...</p>
                    </div>
                  ) : (
                    <>
                      <svg className="w-8 h-8 text-fab-dim mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                      </svg>
                      <p className="text-sm text-fab-muted">Tap to upload a screenshot</p>
                      <p className="text-xs text-fab-dim mt-1">Screenshot of your GEM event page</p>
                    </>
                  )}
                </div>
              )}

              {error && <p className="text-fab-loss text-sm mt-2">{error}</p>}

              {inputMethod === "paste" && (
                <div className="flex justify-end gap-2 mt-4">
                  <button onClick={handleClose} className="px-4 py-2 rounded-lg text-sm text-fab-muted hover:text-fab-text transition-colors">
                    Cancel
                  </button>
                  <button
                    onClick={handleParse}
                    disabled={!pasteText.trim()}
                    className="px-4 py-2 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors disabled:opacity-50"
                  >
                    Parse Event
                  </button>
                </div>
              )}
            </>
          )}

          {/* Review Phase */}
          {phase === "review" && parsedEvent && (
            <>
              {/* Event header */}
              <div className="bg-fab-surface border border-fab-border rounded-lg p-3 mb-4">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-semibold text-fab-text">{parsedEvent.eventName}</span>
                  {parsedEvent.rated && (
                    <span className="px-1.5 py-0.5 rounded bg-fab-gold/15 text-fab-gold text-xs">Rated</span>
                  )}
                  {hasPlayoff && (
                    <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-400 text-xs font-bold">Top 8</span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-fab-dim flex-wrap">
                  <span>{localDate(parsedEvent.eventDate).toLocaleDateString()}</span>
                  {parsedEvent.venue && <span>at {parsedEvent.venue}</span>}
                  <span className="px-1.5 py-0.5 rounded bg-fab-bg text-fab-dim">{parsedEvent.format}</span>
                  {parsedEvent.eventType && parsedEvent.eventType !== "Other" && (
                    <span className="px-1.5 py-0.5 rounded bg-fab-bg text-fab-dim">{parsedEvent.eventType}</span>
                  )}
                </div>
              </div>

              {/* Hero picker */}
              <div className="mb-4">
                <label className="block text-sm text-fab-muted mb-1">Hero you played</label>
                <select
                  value={heroPlayed === "Unknown" && !heroTouched ? "" : heroPlayed}
                  onChange={(e) => { setHeroPlayed(e.target.value || "Unknown"); setHeroTouched(!!e.target.value); setShowHeroWarning(false); }}
                  className="w-full bg-fab-surface border border-fab-border text-fab-text text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-fab-gold"
                >
                  <option value="">Select hero...</option>
                  <option value="Unknown">I don&apos;t remember</option>
                  {VALID_HERO_NAMES.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>

              {/* Decklist link — only for placement events (a finish that generates a
                  feed card), since it renders on that placement card in the feed. */}
              {willPlace && (
                <div className="mb-4">
                  <label className="block text-sm text-fab-muted mb-1">
                    Decklist link <span className="text-fab-dim">(optional)</span>
                  </label>
                  <input
                    type="url"
                    inputMode="url"
                    value={decklistUrl}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDecklistUrl(v);
                      setDecklistError("");
                      const norm = v.trim() ? normalizeDecklistUrl(v) : null;
                      setDecklistWarning(
                        norm && !norm.known
                          ? `Unrecognized decklist site (${norm.host}) — the link will still be saved.`
                          : "",
                      );
                    }}
                    placeholder="https://fabrary.net/decks/..."
                    className="w-full bg-fab-surface border border-fab-border text-fab-text text-sm rounded-lg px-3 py-2 placeholder:text-fab-dim focus:outline-none focus:border-fab-gold"
                  />
                  <p className="text-xs text-fab-dim mt-1">
                    Paste your Fabrary (or other) decklist — it shows as a clickable link on your finish in the activity feed.
                  </p>
                  {decklistError && <p className="text-fab-loss text-xs mt-1">{decklistError}</p>}
                  {decklistWarning && <p className="text-amber-400 text-xs mt-1">{decklistWarning}</p>}
                </div>
              )}

              {/* Match summary */}
              <p className="text-sm text-fab-muted mb-2">
                {parsedEvent.matches.length} match{parsedEvent.matches.length !== 1 ? "es" : ""}{" "}
                <span className="font-semibold">
                  ({wins}W-{losses}L{draws > 0 ? `-${draws}D` : ""})
                </span>
              </p>

              {/* Match table */}
              <div className="bg-fab-surface border border-fab-border rounded-lg overflow-hidden mb-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-fab-muted">
                      <th className="text-left px-3 py-2 font-medium w-14">Round</th>
                      <th className="text-left px-3 py-2 font-medium">Opponent</th>
                      <th className="text-left px-3 py-2 font-medium">Opp. Hero</th>
                      <th className="text-right px-3 py-2 font-medium w-14">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedEvent.matches.map((match, i) => {
                      const roundInfo = splitNotes(match.notes).round;
                      const isPlayoffRound = /^Round P/i.test(roundInfo);
                      const roundNum = roundInfo.replace(/^Round P?/i, "") || `${i + 1}`;
                      const isBye = match.result === MatchResult.Bye;
                      const hasLinkedHero = !!match.opponentHero && match.opponentHero !== "Unknown";
                      return (
                        <tr key={i} className="border-t border-fab-border/50">
                          <td className="px-3 py-2">
                            {isPlayoffRound ? (
                              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-400">P{roundNum}</span>
                            ) : (
                              <span className="text-fab-dim">{roundNum}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-fab-text">{match.opponentName || "Unknown"}</td>
                          <td className="px-3 py-1">
                            {isBye ? (
                              <span className="text-fab-dim text-xs">—</span>
                            ) : hasLinkedHero ? (
                              <span className="text-fab-text text-xs">{match.opponentHero}</span>
                            ) : (
                              <select
                                value={opponentHeroOverrides[i] || ""}
                                onChange={(e) => setOpponentHeroOverrides((prev) => ({ ...prev, [i]: e.target.value }))}
                                className="w-full bg-fab-bg border border-fab-border text-fab-text text-xs rounded px-1.5 py-1 focus:outline-none focus:border-fab-gold"
                              >
                                <option value="">—</option>
                                {VALID_HERO_NAMES.map((h) => (
                                  <option key={h} value={h}>{h}</option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className={`px-3 py-2 text-right font-bold ${resultColors[match.result]}`}>
                            {resultLabels[match.result]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {error && <p className="text-fab-loss text-sm mb-3">{error}</p>}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => {
                    setParsedEvent(null); setPhase("input"); setError("");
                    setDecklistUrl(""); setDecklistError(""); setDecklistWarning("");
                  }}
                  className="px-4 py-2 rounded-lg text-sm text-fab-muted hover:text-fab-text transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleImportClick}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
                >
                  Import {parsedEvent.matches.length} Match{parsedEvent.matches.length !== 1 ? "es" : ""}
                </button>
              </div>
            </>
          )}

          {/* Hero Warning */}
          {showHeroWarning && phase === "review" && (
            <div className="bg-fab-loss/10 border border-fab-loss/30 rounded-lg p-4 mb-4">
              <div className="flex items-center gap-2 mb-2">
                <svg className="w-5 h-5 text-fab-loss shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                <p className="text-sm font-semibold text-fab-loss">No hero selected!</p>
              </div>
              <p className="text-sm text-fab-muted mb-3">
                {heroRequiredHard
                  ? "Events from Feb 24, 2026 onward need a hero. Pick yours above, or \"I don't remember\"."
                  : "Without a hero, your stats will be incomplete and placements will show without a hero on the feed. Select a hero above. Setting opponent heroes helps build community matchup data — fill them in now or edit later from the Events tab."}
              </p>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setShowHeroWarning(false); setConfirmSkipHero(false); setHeroRequiredHard(false); }}
                  className="w-full py-2 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
                >
                  Select a Hero
                </button>
                {!heroRequiredHard && (
                  !confirmSkipHero ? (
                    <button
                      onClick={() => setConfirmSkipHero(true)}
                      className="w-full py-2 rounded-lg text-xs font-semibold bg-fab-surface border border-fab-border text-fab-dim hover:text-fab-muted transition-colors"
                    >
                      Import without hero...
                    </button>
                  ) : (
                    <button
                      onClick={() => { setShowHeroWarning(false); setConfirmSkipHero(false); handleImport(); }}
                      className="w-full py-2 rounded-lg text-sm font-semibold bg-fab-loss/20 border border-fab-loss/30 text-fab-loss hover:bg-fab-loss/30 transition-colors"
                    >
                      Yes, import without hero
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {/* Importing Phase */}
          {phase === "importing" && (
            <div className="text-center py-8">
              <div className="w-8 h-8 border-2 border-fab-gold border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-fab-muted">Importing matches...</p>
            </div>
          )}

          {/* Complete Phase */}
          {phase === "complete" && (
            <div className="text-center py-6">
              <svg className="w-12 h-12 text-fab-win mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-lg font-semibold text-fab-text mb-1">
                {importedCount} match{importedCount !== 1 ? "es" : ""} imported
              </p>
              {skippedCount > 0 && (
                <p className="text-sm text-fab-dim">
                  {skippedCount} duplicate{skippedCount !== 1 ? "s" : ""} skipped
                </p>
              )}
              {completedCount > 0 && (
                <p className="text-sm text-fab-dim">
                  Filled in missing details on {completedCount} match{completedCount !== 1 ? "es" : ""} you already had
                </p>
              )}
              <button
                onClick={handleClose}
                className="mt-4 px-6 py-2 rounded-lg text-sm font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
