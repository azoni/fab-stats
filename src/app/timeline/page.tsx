"use client";
import { notifyGameSaveFailure } from "@/lib/games/save-notify";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGameDay } from "@/components/games/GameDay";
import { GameNav } from "@/components/games/GameNav";
import { GameOver } from "@/components/games/GameOver";
import { TimelineBoard } from "@/components/timeline/TimelineBoard";
import { TimelineResult } from "@/components/timeline/TimelineResult";
import { TimelineShareCard } from "@/components/timeline/TimelineShareCard";
import { generateDailyTimeline, ITEMS_PER_GAME, STARTING_LIVES } from "@/lib/timeline/puzzle-generator";
import { fitsAt } from "@/lib/timeline/placement";
import { createFreshGameState, loadGameState, saveGameState, cleanupOldStates } from "@/lib/timeline/game-state";
import { saveResult, loadStats, markShared } from "@/lib/timeline/firestore";
import { createTimelineFeedEvent } from "@/lib/feed";
import { logActivity } from "@/lib/activity-log";
import { detectTierUp } from "@/lib/badge-tiers";
import { BadgeTierUpPopup } from "@/components/profile/BadgeTierUpPopup";
import { syncAchievementsAfterGame } from "@/lib/achievement-tracking";
import { useGameFx } from "@/components/games/fx";
import { dayName } from "@/lib/games/date";
import type { TimelineGameState, TimelineStats, TimelinePlacement } from "@/lib/timeline/types";
import type { TimelineItem } from "@/lib/timeline/types";

export default function TimelinePage() {
  const { user, profile } = useAuth();
  const { day: dateStr } = useGameDay();
  const items = useMemo(() => generateDailyTimeline(dateStr), [dateStr]);

  const [gameState, setGameState] = useState<TimelineGameState>(() => {
    const saved = loadGameState(dateStr);
    // A tab from before an update may have had other events for this day
    const fits = saved?.placements.every(({ itemId }) => items.some(({ id }) => id === itemId));
    return saved && fits ? saved : createFreshGameState(dateStr);
  });
  const [stats, setStats] = useState<TimelineStats | null>(null);
  const [showResult, setShowResult] = useState(gameState.completed);
  // Celebrate only the win earned this session, never a reload of a done game.
  const [celebrate, setCelebrate] = useState(false);
  const { play, haptic } = useGameFx();
  const [showShare, setShowShare] = useState(false);
  const [badgeTierUp, setBadgeTierUp] = useState<{ tier: import("@/lib/badge-tiers").BadgeTierInfo; count: number } | null>(null);
  const completionSaved = useRef(false);
  const sharedDatesRef = useRef(new Set<string>());

  useEffect(() => { cleanupOldStates(); }, []);

  useEffect(() => {
    if (user) loadStats(user.uid).then(setStats);
  }, [user]);

  const handlePlace = useCallback((position: number) => {
    if (gameState.completed) return;

    const currentItemData = items[gameState.currentItem];
    if (!currentItemData) return;

    // Build the placed items sorted by date to determine correct position
    const placedItems = gameState.placements.map((p) => {
      const item = items.find((it) => it.id === p.itemId)!;
      return { ...item, correct: p.correct };
    });
    placedItems.sort((a, b) => a.date.localeCompare(b.date));

    const isCorrect = fitsAt(placedItems.map((it) => it.date), currentItemData.date, position);
    const placement: TimelinePlacement = {
      itemId: currentItemData.id,
      position,
      correct: isCorrect,
    };

    const newPlacements = [...gameState.placements, placement];
    const newLives = isCorrect ? gameState.lives : gameState.lives - 1;
    const nextItem = gameState.currentItem + 1;
    const allPlaced = nextItem >= ITEMS_PER_GAME;
    const noLives = newLives <= 0;
    const completed = allPlaced || noLives;
    const won = allPlaced && !noLives;

    const newState: TimelineGameState = {
      ...gameState,
      placements: newPlacements,
      currentItem: nextItem,
      completed,
      won,
      lives: newLives,
    };

    setGameState(newState);
    saveGameState(newState);

    if (completed) {
      setShowResult(true);
      if (won) {
        setCelebrate(true);
        play("win");
        haptic("success");
      } else {
        play("lose");
        haptic("error");
      }

      const correctCount = newPlacements.filter((p) => p.correct).length;

      if (user && !completionSaved.current) {
        completionSaved.current = true;
        const result = {
          date: dateStr,
          won,
          livesRemaining: newLives,
          correctPlacements: correctCount,
          timestamp: Date.now(),
          uid: user.uid,
        };
        const oldGamesPlayed = stats?.gamesPlayed ?? 0;
        saveResult(user.uid, result)
          .then(() => loadStats(user.uid))
          .then((s) => {
            if (s) {
              setStats(s);
              const tierUp = detectTierUp("timeline-player", oldGamesPlayed, s.gamesPlayed);
              if (tierUp) setBadgeTierUp({ tier: tierUp, count: s.gamesPlayed });
              syncAchievementsAfterGame(user.uid).catch(() => {});
            }
          })
          .catch(notifyGameSaveFailure);

        if (profile) {
          createTimelineFeedEvent(profile, "completed", dateStr, won, newLives, ITEMS_PER_GAME).catch(() => {});
        }
      }
    }
  }, [gameState, items, dateStr, user, profile, play, haptic]);

  function triggerShared() {
    if (sharedDatesRef.current.has(dateStr)) return;
    sharedDatesRef.current.add(dateStr);
    if (user) {
      markShared(user.uid).catch(() => {});
      logActivity("timeline_share", dateStr);
      if (profile) {
        createTimelineFeedEvent(profile, "shared", dateStr, gameState.won, gameState.lives, ITEMS_PER_GAME).catch(() => {});
      }
    }
  }

  const correctCount = gameState.placements.filter((p) => p.correct).length;

  return (
    <div className="mx-auto max-w-lg sm:p-4">
      <GameNav current="timeline" />

      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-bold text-fab-text">FaB Timeline</h1>
          <p className="text-xs text-fab-muted">{ITEMS_PER_GAME} events · {STARTING_LIVES} lives</p>
        </div>
        <p className="text-xs text-fab-muted">{dayName(dateStr)}</p>
      </div>

      <TimelineBoard
        items={items}
        placements={gameState.placements}
        currentItem={gameState.currentItem}
        lives={gameState.lives}
        completed={gameState.completed}
        onPlace={handlePlace}
      />

      {showResult && (
        <GameOver slug="timeline">
          <TimelineResult
            won={gameState.won}
            correctPlacements={correctCount}
            livesRemaining={gameState.lives}
            stats={stats}
            dateStr={dateStr}
            onShare={() => setShowShare(true)}
            celebrate={celebrate}
          />
        </GameOver>
      )}

      {showShare && (
        <TimelineShareCard
          dateStr={dateStr}
          won={gameState.won}
          placements={gameState.placements}
          livesRemaining={gameState.lives}
          onClose={() => setShowShare(false)}
          onShared={triggerShared}
        />
      )}
      {badgeTierUp && (
        <BadgeTierUpPopup badgeId="timeline-player" badgeName="Historian" tier={badgeTierUp.tier} count={badgeTierUp.count} onClose={() => setBadgeTierUp(null)} />
      )}
    </div>
  );
}
