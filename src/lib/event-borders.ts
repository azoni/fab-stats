import type { PlayoffFinish } from "@/lib/stats";

/** Border colours of the big events on player cards. */
export const EVENT_BORDER_STYLE: Record<string, { border: string; shadow: string; rgb: string }> = {
  Battlegrounds: { border: "#34d399", shadow: "0 0 8px rgba(52,211,153,0.25)", rgb: "52,211,153" },
  "Battle Hardened": { border: "#cd7f32", shadow: "0 0 8px rgba(205,127,50,0.25)", rgb: "205,127,50" },
  "The Calling": { border: "#60a5fa", shadow: "0 0 8px rgba(96,165,250,0.3)", rgb: "96,165,250" },
  Nationals: { border: "#f87171", shadow: "0 0 10px rgba(248,113,113,0.3)", rgb: "248,113,113" },
  "Path to Pro Tour": { border: "#8b5cf6", shadow: "0 0 12px rgba(139,92,246,0.35)", rgb: "139,92,246" },
  "Pro Tour": { border: "#a78bfa", shadow: "0 0 12px rgba(167,139,250,0.35)", rgb: "167,139,250" },
  Worlds: { border: "#fbbf24", shadow: "0 0 12px rgba(251,191,36,0.4), 0 0 24px rgba(251,191,36,0.15)", rgb: "251,191,36" },
};

/** The way to a big event has its color, only paler. */
const PALER: Record<string, string> = { ProQuest: "#c4b5fd", "Road to Nationals": "#fca5a5", Skirmish: "#93c5fd" };

/** The color of a kind of event. Those without one of their own are steel. */
export const eventColor = (eventType: string): string =>
  EVENT_BORDER_STYLE[eventType]?.border ?? PALER[eventType] ?? "#9fb2c4";

/** Which of two big events counts for more: the higher number. */
export const EVENT_BORDER_RANK: Record<string, number> = {
  Battlegrounds: 1,
  "Battle Hardened": 2,
  "The Calling": 3,
  Nationals: 4,
  "Path to Pro Tour": 5,
  "Pro Tour": 6,
  Worlds: 7,
};

export const PLACEMENT_RANK: Record<string, number> = { top8: 1, top4: 2, finalist: 3, champion: 4 };

/** The border of a player's card: the finish the player picked, or by default the
 *  biggest event together with the best placement. An empty pick means no border. */
export function cardBorderFor(
  finishes: Pick<PlayoffFinish, "eventType" | "type">[],
  pick: { eventType?: string; placement?: string },
  allowAnyPick = false,
): { border: string; shadow: string; rgb: string; placement: number } | null {
  const { eventType, placement } = pick;
  if (eventType === "" && placement === "") return null;
  if (
    eventType && placement && EVENT_BORDER_STYLE[eventType]
    && (allowAnyPick || finishes.some((f) => f.eventType === eventType && f.type === placement))
  ) {
    return { ...EVENT_BORDER_STYLE[eventType], placement: PLACEMENT_RANK[placement] || 0 };
  }

  let best: string | null = null;
  let bestPlacement = 0;
  for (const f of finishes) {
    if ((EVENT_BORDER_RANK[f.eventType] || 0) > (best ? EVENT_BORDER_RANK[best] : 0)) best = f.eventType;
    bestPlacement = Math.max(bestPlacement, PLACEMENT_RANK[f.type] || 0);
  }
  return best ? { ...EVENT_BORDER_STYLE[best], placement: bestPlacement } : null;
}
