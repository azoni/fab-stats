"use client";

import { useTimeLeft } from "@/hooks/useToday";

/** "Next puzzle in 5h 12m", counting down */
export function NextPuzzleCountdown({ label = "Next puzzle in", className }: { label?: string; className?: string }) {
  const left = useTimeLeft();
  return (
    <p className={className ?? "text-[10px] text-fab-dim text-center"}>
      {label} {left}
    </p>
  );
}
