import { StatRows } from "./showcase/StatHighlightCard";

/** As wide as the words will be, about */
const room = (letters: number) => "\u00a0".repeat(letters);

/** What the server writes in (netlify/edge-functions/og-rewrite.ts), React lets stand */
const awaits = (words: string, className = "") => ({
  "data-awaits": words,
  suppressHydrationWarning: true,
  className: `${className} awaits-words`,
});

/**
 * A player's page until its data is there. If the server knows the player, it has written in who they
 * are and their main numbers, and a visitor sees them long before the page's code is loaded. What it
 * doesn't know stays a grey bar. The parts lie where the finished page has them.
 */
export function ProfileLoading() {
  return (
    <div className="space-y-5">
      <div className="min-h-[190px] rounded-xl border border-fab-border bg-fab-surface/80 p-5 sm:min-h-[138px]">
        <div className="flex items-center gap-4">
          <div
            {...awaits(
              "initial",
              "flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-fab-gold/20 bg-(image:--player-picture) bg-cover text-3xl font-bold text-fab-gold",
            )}
          >
            {room(1)}
          </div>
          <div className="min-w-0">
            <h1 {...awaits("name", "w-fit text-2xl font-bold text-fab-gold")}>{room(16)}</h1>
            <p {...awaits("username", "mt-1 w-fit text-sm text-fab-dim")}>{room(12)}</p>
          </div>
        </div>
      </div>
      <div className="h-[46px] rounded-xl border border-fab-border bg-fab-surface/60" />
      <StatRows
        title="Stats"
        rows={[
          [
            "Win Rate",
            <span key="winRate" {...awaits("winRate")}>
              {room(6)}
            </span>,
          ],
          [
            "Total Matches",
            <span key="totalMatches" {...awaits("totalMatches")}>
              {room(5)}
            </span>,
          ],
          [
            "Events Played",
            <span key="eventsPlayed" {...awaits("eventsPlayed")}>
              {room(4)}
            </span>,
          ],
          [
            "Best Win Streak",
            <span key="longestWinStreak" {...awaits("longestWinStreak")}>
              {room(3)}
            </span>,
          ],
        ]}
      />
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg border border-fab-border bg-fab-surface/40" />
        ))}
      </div>
    </div>
  );
}
