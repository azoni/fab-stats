"use client";
import { useState } from "react";
import type { TimelineItem, TimelinePlacement } from "@/lib/timeline/types";
import { ITEMS_PER_GAME } from "@/lib/timeline/puzzle-generator";
import { fitsAt } from "@/lib/timeline/placement";
import { useGameFx } from "@/components/games/fx";

function LivesDisplay({ lives, losingLife = false }: { lives: number; losingLife?: boolean }) {
  return (
    <div className="flex gap-1 justify-center mb-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <span
          key={i}
          className={`text-sm transition-all ${i < lives ? "text-fab-loss opacity-100" : "text-fab-border opacity-30"} ${
            // The heart about to be spent shakes during the wrong-placement feedback
            // (the lives prop only drops when the 1200ms feedback commits).
            losingLife && i === lives - 1 ? "game-shake" : ""
          }`}
        >
          {i < lives ? "\u2764" : "\u2764"}
        </span>
      ))}
    </div>
  );
}

/** Without a current item the game is over. */
function ProgressDots({ placements, currentItem }: { placements: TimelinePlacement[]; currentItem?: number }) {
  return (
    <div className="flex gap-1.5 justify-center mb-4">
      {Array.from({ length: ITEMS_PER_GAME }).map((_, i) => {
        const placement = placements[i];
        let color = "bg-fab-border";
        if (placement?.correct) color = "bg-fab-win";
        else if (placement && !placement.correct) color = "bg-fab-loss";
        else if (i === currentItem) color = "bg-fab-gold";
        return <div key={i} className={`w-6 h-2 rounded-full ${color} transition-colors`} />;
      })}
    </div>
  );
}

function InsertSlot({ index, onClick, disabled }: { index: number; onClick: () => void; disabled: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-full py-2 my-1 border border-dashed border-fab-gold/30 rounded-lg text-[10px] text-fab-gold/60 hover:border-fab-gold/60 hover:bg-fab-gold/5 hover:text-fab-gold transition-all disabled:opacity-30 disabled:cursor-not-allowed"
    >
      Place here
    </button>
  );
}

export function TimelineBoard({
  items,
  placements,
  currentItem,
  lives,
  completed,
  onPlace,
}: {
  items: TimelineItem[];
  placements: TimelinePlacement[];
  currentItem: number;
  lives: number;
  completed: boolean;
  onPlace: (position: number) => void;
}) {
  const [showFeedback, setShowFeedback] = useState(false);
  const [lastPlacement, setLastPlacement] = useState<TimelinePlacement | null>(null);
  // The row that just slotted into the timeline (post-commit) — it flips in with
  // its real date, so the commit moment is visible instead of silent.
  const [lastPlacedId, setLastPlacedId] = useState<number | null>(null);
  const { play, haptic } = useGameFx();

  // Build the placed items sorted by their actual date
  const placedItems = placements.map((p) => {
    const item = items.find((it) => it.id === p.itemId)!;
    return { ...item, correct: p.correct };
  });
  placedItems.sort((a, b) => a.date.localeCompare(b.date));

  const currentItemData = items[currentItem];

  if (!currentItemData || completed) {
    const inOrder = items
      .map((item) => ({ ...item, correct: placements.find((p) => p.itemId === item.id)?.correct }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return (
      <div>
        <ProgressDots placements={placements} />
        <LivesDisplay lives={lives} />

        {/* All of the day's events as they really were, also those that the lives didn't last for.
            They cascade in once when the game ends */}
        <ol className="space-y-1 mt-3">
          {inOrder.map((item, i) => (
            <li
              key={item.id}
              className={`game-rise flex items-center gap-3 px-3 py-2 rounded-lg border text-sm ${
                item.correct === undefined
                  ? "border-fab-border"
                  : item.correct
                    ? "border-fab-win/30 bg-fab-win/5"
                    : "border-fab-loss/30 bg-fab-loss/5"
              }`}
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <span className="text-[10px] text-fab-dim font-mono shrink-0">{item.date}</span>
              <span className={item.correct === undefined ? "text-fab-muted" : "text-fab-text"}>{item.label}</span>
              {item.correct === undefined && (
                <span className="ml-auto shrink-0 text-[10px] text-fab-dim">not placed</span>
              )}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  function handlePlace(position: number) {
    if (showFeedback) return;

    const isCorrect = fitsAt(placedItems.map((it) => it.date), currentItemData.date, position);
    const placement: TimelinePlacement = {
      itemId: currentItemData.id,
      position,
      correct: isCorrect,
    };

    play(isCorrect ? "correct" : "wrong");
    haptic(isCorrect ? "success" : "error");
    setLastPlacement(placement);
    setShowFeedback(true);

    const placedId = currentItemData.id;
    setTimeout(() => {
      onPlace(position);
      setShowFeedback(false);
      setLastPlacement(null);
      // Mark the committed row so it flips into the timeline with its date.
      setLastPlacedId(placedId);
      setTimeout(() => setLastPlacedId(null), 800);
    }, 1200);
  }

  return (
    <div>
      <ProgressDots placements={placements} currentItem={currentItem} />
      <LivesDisplay lives={lives} losingLife={showFeedback && lastPlacement !== null && !lastPlacement.correct} />

      {/* Current item to place — each new event flips in; feedback beats land on the card */}
      <div className="mb-4 text-center">
        <p className="text-[10px] text-fab-dim">Item {currentItem + 1}/{ITEMS_PER_GAME}</p>
        <div
          key={currentItemData.id}
          className={`game-flip-in mt-2 px-4 py-3 bg-fab-gold/10 border border-fab-gold/30 rounded-lg ${
            showFeedback && lastPlacement ? (lastPlacement.correct ? "game-match-pop" : "game-shake") : ""
          }`}
        >
          <p className="text-sm font-medium text-fab-gold">{currentItemData.label}</p>
          <p className="text-[10px] text-fab-dim mt-1 uppercase tracking-wider">{currentItemData.category}</p>
        </div>
        {showFeedback && lastPlacement && (
          <p className={`game-pop text-xs font-bold mt-2 ${lastPlacement.correct ? "text-fab-win" : "text-fab-loss"}`}>
            {lastPlacement.correct ? "Correct!" : `Wrong! It was ${currentItemData.date}`}
          </p>
        )}
      </div>

      {/* Timeline with insert slots */}
      <div className="space-y-0">
        {placedItems.length === 0 ? (
          <InsertSlot index={0} onClick={() => handlePlace(0)} disabled={showFeedback} />
        ) : (
          <>
            <InsertSlot index={0} onClick={() => handlePlace(0)} disabled={showFeedback} />
            {placedItems.map((item, i) => {
              const justPlaced = item.id === lastPlacedId;
              return (
              <div key={item.id}>
                <div
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg border text-sm ${
                    justPlaced
                      ? `game-flip-in ${item.correct ? "border-fab-win/50 bg-fab-win/5" : "border-fab-loss/50 bg-fab-loss/5"}`
                      : "border-fab-border bg-fab-surface"
                  }`}
                >
                  <span className="text-[10px] text-fab-dim font-mono shrink-0">{item.date}</span>
                  <span className="text-fab-text">{item.label}</span>
                </div>
                <InsertSlot index={i + 1} onClick={() => handlePlace(i + 1)} disabled={showFeedback} />
              </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
