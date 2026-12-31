import Link from "next/link";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { localDate } from "@/lib/constants";
import { isUpToDate } from "@/lib/gem-update-state";
import { getWrappedSeason } from "@/lib/wrapped";
import type { MatchRecord } from "@/types";

const QUIET_DAYS = 21;

/** For a review that may miss the last weeks: many players import once and come back months later. */
export function NewerMatchesHint({ matches, className = "" }: { matches: MatchRecord[]; className?: string }) {
  const gem = useGemUpdate();
  const newest = matches.reduce((latest, m) => (m.date > latest ? m.date : latest), "");
  const season = getWrappedSeason();
  if (!newest || !season || !newest.startsWith(season) || isUpToDate(gem, Date.now())) return null;

  // Counted to the end of that year: a quiet January says nothing about it
  const end = Math.min(Date.now(), Date.UTC(Number(season), 11, 31));
  if ((end - Date.parse(`${newest.slice(0, 10)}T00:00:00Z`)) / 86_400_000 < QUIET_DAYS) return null;

  const day = localDate(newest).toLocaleDateString("en-US", { month: "long", day: "numeric" });
  return (
    <p className={`text-base leading-snug text-fab-dim ${className}`}>
      Played since {day.replace(" ", "\u00a0")}?{" "}
      <Link href="/import" className="whitespace-nowrap font-semibold text-fab-gold hover:underline">
        Import the rest
      </Link>
    </p>
  );
}
