"use client";
import { notifyGameSaveFailure } from "@/lib/games/save-notify";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useGameDay } from "@/components/games/GameDay";
import { GameNav } from "@/components/games/GameNav";
import { GameOver } from "@/components/games/GameOver";
import { TriviaBoard } from "@/components/trivia/TriviaBoard";
import { TriviaResult } from "@/components/trivia/TriviaResult";
import { generateDailyQuestions, QUESTIONS_PER_GAME, WIN_THRESHOLD } from "@/lib/trivia/puzzle-generator";
import { createFreshGameState, loadGameState, saveGameState, cleanupOldStates } from "@/lib/trivia/game-state";
import { saveResult, loadStats, markShared } from "@/lib/trivia/firestore";
import { createTriviaFeedEvent } from "@/lib/feed";
import { logActivity } from "@/lib/activity-log";
import { detectTierUp } from "@/lib/badge-tiers";
import { BadgeTierUpPopup } from "@/components/profile/BadgeTierUpPopup";
import { syncAchievementsAfterGame } from "@/lib/achievement-tracking";
import { useGameFx } from "@/components/games/fx";
import { dayName } from "@/lib/games/date";
import type { TriviaGameState, TriviaStats, TriviaAnswer } from "@/lib/trivia/types";
import type { TriviaQuestion } from "@/lib/trivia/question-bank";

export default function TriviaPage() {
  const { user, profile } = useAuth();
  const { day: dateStr } = useGameDay();
  const questions = useMemo(() => generateDailyQuestions(dateStr), [dateStr]);

  const [gameState, setGameState] = useState<TriviaGameState>(() => {
    if (typeof window === "undefined") return createFreshGameState(dateStr);
    return loadGameState(dateStr) || createFreshGameState(dateStr);
  });
  const [stats, setStats] = useState<TriviaStats | null>(null);
  const [showResult, setShowResult] = useState(gameState.completed);
  const [celebrate, setCelebrate] = useState(false);
  const { play, haptic } = useGameFx();
  const [badgeTierUp, setBadgeTierUp] = useState<{ tier: import("@/lib/badge-tiers").BadgeTierInfo; count: number } | null>(null);
  const completionSaved = useRef(false);
  const sharedDatesRef = useRef(new Set<string>());

  useEffect(() => { cleanupOldStates(); }, []);

  useEffect(() => {
    if (user) loadStats(user.uid).then(setStats);
  }, [user]);

  const handleAnswer = useCallback((questionId: number, selectedIndex: number) => {
    if (gameState.completed) return;

    const question = questions.find((q) => q.id === questionId);
    if (!question) return;

    const correct = selectedIndex === question.correctIndex;
    const answer: TriviaAnswer = { questionId, selectedIndex, correct };
    const newAnswers = [...gameState.answers, answer];
    const newScore = gameState.score + (correct ? 1 : 0);
    const nextQ = gameState.currentQuestion + 1;
    const completed = nextQ >= QUESTIONS_PER_GAME;
    const won = completed && newScore >= WIN_THRESHOLD;

    const newState: TriviaGameState = {
      ...gameState,
      answers: newAnswers,
      currentQuestion: nextQ,
      completed,
      won,
      score: newScore,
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

      if (user && !completionSaved.current) {
        completionSaved.current = true;
        const result = {
          date: dateStr,
          won,
          score: newScore,
          timestamp: Date.now(),
          uid: user.uid,
        };
        const oldGamesPlayed = stats?.gamesPlayed ?? 0;
        saveResult(user.uid, result)
          .then(() => loadStats(user.uid))
          .then((s) => {
            if (s) {
              setStats(s);
              const tierUp = detectTierUp("trivia-player", oldGamesPlayed, s.gamesPlayed);
              if (tierUp) setBadgeTierUp({ tier: tierUp, count: s.gamesPlayed });
              syncAchievementsAfterGame(user.uid).catch(() => {});
            }
          })
          .catch(notifyGameSaveFailure);

        if (profile) {
          createTriviaFeedEvent(profile, "completed", dateStr, won, newScore, QUESTIONS_PER_GAME).catch(() => {});
        }
      }
    }
  }, [gameState, questions, dateStr, user, profile, play, haptic]);

  function triggerShared() {
    if (sharedDatesRef.current.has(dateStr)) return;
    sharedDatesRef.current.add(dateStr);
    if (user) {
      markShared(user.uid).catch(() => {});
      logActivity("trivia_share", dateStr);
      if (profile) {
        createTriviaFeedEvent(profile, "shared", dateStr, gameState.won, gameState.score, QUESTIONS_PER_GAME).catch(() => {});
      }
    }
  }

  return (
    <div className="mx-auto max-w-lg sm:p-4">
      <GameNav current="trivia" />

      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-bold text-fab-text">FaB Trivia</h1>
          <p className="text-xs text-fab-muted">{QUESTIONS_PER_GAME} daily questions · Need {WIN_THRESHOLD} to win</p>
        </div>
        <p className="text-xs text-fab-muted">{dayName(dateStr)}</p>
      </div>

      <TriviaBoard
        questions={questions}
        answers={gameState.answers}
        currentQuestion={gameState.currentQuestion}
        completed={gameState.completed}
        onAnswer={handleAnswer}
      />

      {showResult && (
        <GameOver slug="trivia">
          <TriviaResult
            won={gameState.won}
            score={gameState.score}
            stats={stats}
            dateStr={dateStr}
            onShared={triggerShared}
            answers={gameState.answers}
            celebrate={celebrate}
          />
        </GameOver>
      )}

      {badgeTierUp && (
        <BadgeTierUpPopup badgeId="trivia-player" badgeName="Trivia Buff" tier={badgeTierUp.tier} count={badgeTierUp.count} onClose={() => setBadgeTierUp(null)} />
      )}
    </div>
  );
}
