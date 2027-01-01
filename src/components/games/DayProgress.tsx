/** How much of today is done, and how many days in a row there was at least one game. */
export function DayProgress({ done, of, streak }: { done: number; of: number; streak: number }) {
  return (
    <div className="space-y-2 text-sm font-semibold">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-fab-text">
          {done} of {of} done today
        </p>
        {streak > 1 && <p className="text-fab-gold">🔥 {streak} days in a row</p>}
      </div>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < done ? "bg-fab-gold" : "bg-fab-border"}`} />
        ))}
      </div>
    </div>
  );
}
