"use client";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { X } from "lucide-react";
import { FinishBadge } from "@/components/events/FinishBadge";
import { HeroImg } from "@/components/heroes/HeroImg";
import { MissingHeroes } from "@/components/heroes/MissingHeroes";
import { OtherResult } from "@/components/import/ImportedResult";
import { useAuth } from "@/contexts/AuthContext";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { useMatches } from "@/hooks/useMatches";
import type { BigFinish } from "@/lib/big-finishes";
import { localDate } from "@/lib/constants";
import {
  computeBigFinishes,
  computeEventStats,
  computeOverallStats,
  eventFinish,
  eventsWithoutHero,
} from "@/lib/stats";
import type { EventStats } from "@/types";

const PlacementShareModal = dynamic(
  () => import("@/components/import/PlacementShareCard").then((m) => ({ default: m.PlacementShareModal })),
  { ssr: false },
);

/** So many events are listed one by one. More of them are somebody's whole history. */
const LISTED = 4;

const day = (date: string) => localDate(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function EventRow({ event }: { event: EventStats }) {
  const hero = event.matches.find((m) => m.heroPlayed && m.heroPlayed !== "Unknown")?.heroPlayed;
  const finish = eventFinish(event);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      {hero ? <HeroImg name={hero} size="sm" /> : <span className="h-6 w-6 shrink-0 rounded-full bg-fab-bg" />}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-fab-text">{event.eventName}</span>
          {finish && <FinishBadge finish={finish} />}
        </p>
        <p className="truncate text-xs text-fab-dim">
          {[day(event.eventDate), event.format, hero?.split(",")[0]].filter(Boolean).join(", ")}
        </p>
      </div>
      <p className="shrink-0 text-base font-bold tabular-nums">
        <span className="text-fab-win">{event.wins}</span>
        <span className="text-fab-dim">-</span>
        <span className="text-fab-loss">{event.losses}</span>
        {event.draws > 0 && <span className="text-fab-draw">-{event.draws}</span>}
      </p>
    </li>
  );
}

/** What came in from GEM by itself: at the top of the home page until the player puts it away. */
export function GemNews() {
  const { profile } = useAuth();
  const { memory, putNewsAway } = useGemUpdate();
  const { matches, updateMatches } = useMatches();
  const [sharing, setSharing] = useState<BigFinish | null>(null);

  const news = useMemo(() => new Set(memory.news?.ids), [memory.news]);
  const { count, events, results, heroless, before, after } = useMemo(() => {
    const here = computeEventStats(matches).filter((event) => event.matches.some((m) => news.has(m.id)));
    const earlier = computeOverallStats(matches.filter((m) => !news.has(m.id)));
    return {
      count: matches.filter((m) => news.has(m.id)).length,
      events: here,
      results: computeBigFinishes(here),
      heroless: eventsWithoutHero(matches).filter((event) => event.ids.some((id) => news.has(id))),
      before: earlier.totalMatches > 0 ? earlier.overallWinRate : null,
      after: computeOverallStats(matches).overallWinRate,
    };
  }, [matches, news]);
  if (count === 0) return null;

  const all = events.length > LISTED;
  const playerName = profile?.displayName || profile?.username;
  const achievements = memory.news?.achievements ?? [];
  const moved = before !== null && before.toFixed(1) !== after.toFixed(1);

  return (
    <div className="space-y-3">
      <section
        aria-label="New from GEM"
        className="overflow-hidden rounded-lg border border-fab-gold/40 bg-fab-surface"
      >
        <div className="flex items-start gap-3 border-b border-fab-border/50 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-fab-text">
              {count} new match{count === 1 ? "" : "es"} from GEM
            </h2>
            <p className="mt-0.5 text-sm text-fab-muted">
              {all ? `From ${events.length} events, all saved. ` : ""}
              {moved
                ? `Your win rate went from ${before.toFixed(1)}% to ${after.toFixed(1)}%.`
                : `Your win rate is ${after.toFixed(1)}%.`}
            </p>
          </div>
          <button
            type="button"
            onClick={putNewsAway}
            aria-label="Put this away"
            className="-mr-1.5 -mt-1 rounded-md p-1.5 text-fab-dim transition-colors hover:bg-fab-surface-hover hover:text-fab-text"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <ul className="divide-y divide-fab-border/50">
          {events.slice(0, LISTED).map((event) => (
            <EventRow key={`${event.eventName} ${event.eventDate} ${event.venue}`} event={event} />
          ))}
        </ul>
        {(all || achievements.length > 0) && (
          <p className="border-t border-fab-border/50 px-4 py-2.5 text-sm text-fab-muted">
            {all && (
              <Link href="/events" className="font-semibold text-fab-gold hover:underline">
                See all your events
              </Link>
            )}
            {all && achievements.length > 0 && ". "}
            {achievements.length > 0 && (
              <>
                New achievement{achievements.length === 1 ? "" : "s"}:{" "}
                <Link href="/achievements" className="font-semibold text-fab-gold hover:underline">
                  {achievements.slice(0, 3).join(", ")}
                  {achievements.length > 3 && ` and ${achievements.length - 3} more`}
                </Link>
              </>
            )}
          </p>
        )}
      </section>

      {results.length > 0 && (
        <ul className="space-y-3">
          {results.slice(0, 2).map((finish) => (
            <OtherResult
              key={`${finish.eventName} ${finish.date}`}
              finish={finish}
              onShare={playerName ? () => setSharing(finish) : undefined}
            />
          ))}
        </ul>
      )}

      <MissingHeroes
        events={heroless}
        hint="Everything is saved, so you can also do this later on the Events page."
        onSet={(ids, hero) => updateMatches(ids, { heroPlayed: hero })}
      />

      {sharing && playerName && (
        <PlacementShareModal playerName={playerName} finish={sharing} onClose={() => setSharing(null)} />
      )}
    </div>
  );
}
