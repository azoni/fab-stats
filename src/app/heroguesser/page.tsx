"use client";
import { notifyGameSaveFailure } from "@/lib/games/save-notify";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGameDay } from "@/components/games/GameDay";
import { GameNav } from "@/components/games/GameNav";
import { GameOver } from "@/components/games/GameOver";
import { HeroGuesserBoard } from "@/components/heroguesser/HeroGuesserBoard";
import { HeroGuesserResult } from "@/components/heroguesser/HeroGuesserResult";
import { generateDailyHero, compareHeroes, getHeroPool, getPoolHero } from "@/lib/heroguesser/puzzle-generator";
import { createFreshGameState, loadGameState, saveGameState, cleanupOldStates } from "@/lib/heroguesser/game-state";
import { saveResult, loadStats, markShared } from "@/lib/heroguesser/firestore";
import { createHeroGuesserFeedEvent } from "@/lib/feed";
import { logActivity } from "@/lib/activity-log";
import { getHeroByName } from "@/lib/heroes";
import { useGameFx } from "@/components/games/fx";
import { dayName } from "@/lib/games/date";
import { detectTierUp } from "@/lib/badge-tiers";
import { BadgeTierUpPopup } from "@/components/profile/BadgeTierUpPopup";
import { syncAchievementsAfterGame } from "@/lib/achievement-tracking";
import type { HeroGuesserGameState, HeroGuesserStats } from "@/lib/heroguesser/types";

export default function HeroGuesserPage() {
  const { user, profile } = useAuth();
  const { day: dateStr } = useGameDay();
  const answer = useMemo(() => generateDailyHero(dateStr), [dateStr]);
  const heroPool = getHeroPool(dateStr);

  const [gameState, setGameState] = useState<HeroGuesserGameState>(() => {
    if (typeof window === "undefined") return createFreshGameState(dateStr);
    return loadGameState(dateStr) || createFreshGameState(dateStr);
  });
  const [stats, setStats] = useState<HeroGuesserStats | null>(null);
  const [showResult, setShowResult] = useState(gameState.completed);
  // Celebrate only on the win that happens this session (not on a reload of a
  // previously-solved puzzle), so confetti/sound don't replay on every visit.
  const [celebrate, setCelebrate] = useState(false);
  const { play, haptic } = useGameFx();
  const [badgeTierUp, setBadgeTierUp] = useState<{ tier: import("@/lib/badge-tiers").BadgeTierInfo; count: number } | null>(null);
  const completionSaved = useRef(false);
  const sharedDatesRef = useRef(new Set<string>());

  // Cleanup old states on mount
  useEffect(() => { cleanupOldStates(); }, []);

  // Load stats
  useEffect(() => {
    if (user) loadStats(user.uid).then(setStats);
  }, [user]);

  const handleGuess = useCallback((heroName: string) => {
    if (gameState.completed || gameState.guesses.length >= gameState.maxGuesses) return;

    // Resolve against the frozen pool so the guess's attributes match the frozen answer's.
    const guessHero = getPoolHero(heroName, dateStr) ?? getHeroByName(heroName);
    if (!guessHero) return;

    const clues = compareHeroes(guessHero, answer);
    const won = guessHero.name === answer.name;
    const isLast = gameState.guesses.length + 1 >= gameState.maxGuesses;
    const completed = won || isLast;

    const newState: HeroGuesserGameState = {
      ...gameState,
      guesses: [...gameState.guesses, { heroName, clues }],
      completed,
      won,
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
      // Save to Firestore
      if (user && !completionSaved.current) {
        completionSaved.current = true;
        const result = {
          date: dateStr,
          won,
          guessCount: newState.guesses.length,
          timestamp: Date.now(),
          uid: user.uid,
        };
        const oldGamesPlayed = stats?.gamesPlayed ?? 0;
        saveResult(user.uid, result)
          .then(() => loadStats(user.uid))
          .then((s) => {
            if (s) {
              setStats(s);
              const tierUp = detectTierUp("heroguesser-player", oldGamesPlayed, s.gamesPlayed);
              if (tierUp) setBadgeTierUp({ tier: tierUp, count: s.gamesPlayed });
              syncAchievementsAfterGame(user.uid).catch(() => {});
            }
          })
          .catch(notifyGameSaveFailure);

        // Post feed event
        if (profile) {
          createHeroGuesserFeedEvent(profile, "completed", dateStr, won, newState.guesses.length, gameState.maxGuesses).catch(() => {});
        }
      }
    }
  }, [gameState, answer, dateStr, user, profile, play, haptic]);

  function triggerShared() {
    if (sharedDatesRef.current.has(dateStr)) return;
    sharedDatesRef.current.add(dateStr);
    if (user) {
      markShared(user.uid).catch(() => {});
      logActivity("heroguesser_share", dateStr);
      if (profile) {
        createHeroGuesserFeedEvent(profile, "shared", dateStr, gameState.won, gameState.guesses.length, gameState.maxGuesses).catch(() => {});
      }
    }
  }

  return (
    <div className="mx-auto max-w-lg sm:p-4">
      <GameNav current="heroguesser" />

      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-bold text-fab-text">Hero Guesser</h1>
          <p className="text-xs text-fab-muted">Guess the hero in {gameState.maxGuesses} tries</p>
        </div>
        <p className="text-xs text-fab-muted">{dayName(dateStr)}</p>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 mb-4 text-[9px] text-fab-dim">
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-fab-win/40" /> Correct</div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-yellow-500/30" /> Close</div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-sm bg-fab-loss/30" /> Wrong</div>
      </div>

      <HeroGuesserBoard
        guesses={gameState.guesses}
        maxGuesses={gameState.maxGuesses}
        heroPool={heroPool}
        completed={gameState.completed}
        onGuess={handleGuess}
      />

      {showResult && (
        <GameOver slug="heroguesser">
          <HeroGuesserResult
            won={gameState.won}
            guessCount={gameState.guesses.length}
            maxGuesses={gameState.maxGuesses}
            answer={answer}
            stats={stats}
            dateStr={dateStr}
            onShared={triggerShared}
            guesses={gameState.guesses}
            celebrate={celebrate}
          />
        </GameOver>
      )}

      {badgeTierUp && (
        <BadgeTierUpPopup
          badgeId="heroguesser-player"
          badgeName="Hero Guesser"
          tier={badgeTierUp.tier}
          count={badgeTierUp.count}
          onClose={() => setBadgeTierUp(null)}
        />
      )}
    </div>
  );
}
