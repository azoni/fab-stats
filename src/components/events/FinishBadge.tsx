import { FINISH_LABEL, type Finish } from "@/lib/placements";

const COLORS: Record<Finish, string> = {
  champion: "bg-yellow-500/20 text-yellow-400",
  finalist: "bg-gray-400/15 text-gray-300",
  top4: "bg-amber-500/15 text-amber-400",
  top8: "bg-orange-500/15 text-orange-400",
};

/** "Champion", "Top 4", … next to the name of an event. */
export function FinishBadge({ finish }: { finish: Finish }) {
  return <span className={`px-1.5 py-0.5 rounded text-xs font-bold ${COLORS[finish]}`}>{FINISH_LABEL[finish]}</span>;
}
