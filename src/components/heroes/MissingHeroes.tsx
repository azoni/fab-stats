"use client";
import { useState } from "react";
import { HeroSelect } from "@/components/heroes/HeroSelect";
import { localDate } from "@/lib/constants";
import type { HerolessEvent } from "@/lib/stats";

const countEvents = (n: number) => `${n} event${n === 1 ? "" : "s"}`;

/**
 * For the events that don't say which hero the player used: one hero, set for as many
 * of them at once as they tick. By format, because that decides which heroes there are.
 */
export function MissingHeroes({ events, onSet, hint }: {
  events: HerolessEvent[];
  onSet: (matchIds: string[], hero: string) => Promise<void>;
  hint?: string;
}) {
  const [chosenFormat, setChosenFormat] = useState("");
  const [hero, setHero] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ text: string; failed?: boolean } | null>(null);

  const perFormat = new Map<string, HerolessEvent[]>();
  for (const event of events) perFormat.set(event.format, [...(perFormat.get(event.format) ?? []), event]);
  const formats = [...perFormat.keys()].sort((a, b) => perFormat.get(b)!.length - perFormat.get(a)!.length);
  const format = perFormat.has(chosenFormat) ? chosenFormat : formats[0];
  const shown = perFormat.get(format) ?? [];
  // A single one needs no tick: after a weekly sync only the hero is left to choose.
  const single = shown.length === 1;
  const picked = single ? shown : shown.filter((event) => ticked.has(event.ids[0]));

  function tick(some: HerolessEvent[], on: boolean) {
    const next = new Set(ticked);
    for (const { ids } of some) {
      if (on) next.add(ids[0]);
      else next.delete(ids[0]);
    }
    setTicked(next);
  }

  async function save() {
    setSaving(true);
    setNote(null);
    try {
      await onSet(picked.flatMap((event) => event.ids), hero);
      setNote({ text: `${hero} is set for ${countEvents(picked.length)}.` });
      setChosenFormat(format); // Another one may have more events now
      setTicked(new Set());
      setHero("");
    } catch {
      setNote({ text: "That wasn't saved. Please check your connection and try again.", failed: true });
    }
    setSaving(false);
  }

  if (events.length === 0) {
    return note && <p role="status" className="rounded-lg border border-fab-win/30 bg-fab-win/10 px-4 py-3 text-sm text-fab-win">{note.text} Every event has a hero now.</p>;
  }

  return (
    <section aria-label="Set your heroes" className="space-y-3 rounded-lg border border-fab-gold/30 bg-fab-surface p-4">
      <div>
        <h2 className="text-base font-bold text-fab-text">Which hero did you play?</h2>
        <p className="mt-0.5 text-sm text-fab-muted">
          {events.length === 1
            ? "One event doesn't say. Pick the hero you played there."
            : `${events.length} events don't say. Pick a hero, tick the events where you played it, and set them all at once.`}
          {hint && ` ${hint}`}
        </p>
      </div>

      {formats.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {formats.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === format}
              onClick={() => { setChosenFormat(f); setHero(""); }}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                f === format ? "border-fab-gold/50 bg-fab-gold/15 text-fab-gold" : "border-fab-border bg-fab-bg text-fab-muted hover:text-fab-text"
              }`}
            >
              {f} ({perFormat.get(f)!.length})
            </button>
          ))}
        </div>
      )}

      <HeroSelect value={hero} onChange={setHero} label={formats.length > 1 ? `Your hero in ${format}` : "Your hero"} format={format} />

      <div className="overflow-hidden rounded-md border border-fab-border bg-fab-bg">
        {!single && (
          <label className="flex cursor-pointer items-center gap-3 border-b border-fab-border px-3 py-2.5 text-sm font-semibold text-fab-text">
            <input
              type="checkbox"
              checked={picked.length === shown.length}
              onChange={(e) => tick(shown, e.target.checked)}
              className="h-4 w-4 shrink-0 accent-fab-gold"
            />
            All {countEvents(shown.length)}
          </label>
        )}
        <div className="max-h-72 divide-y divide-fab-border/50 overflow-y-auto">
          {shown.map((event) => (
            <label key={event.ids[0]} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-fab-surface-hover">
              <input
                type="checkbox"
                checked={single || ticked.has(event.ids[0])}
                disabled={single}
                onChange={(e) => tick([event], e.target.checked)}
                className="h-4 w-4 shrink-0 accent-fab-gold"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fab-text">{event.eventName}</span>
                <span className="block text-xs text-fab-dim">
                  {localDate(event.eventDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-fab-muted">
                {event.wins}-{event.losses}{event.draws > 0 && `-${event.draws}`}
              </span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={save}
        disabled={saving || !hero || picked.length === 0}
        className="min-h-[44px] w-full rounded-md bg-fab-gold px-4 py-2.5 text-sm font-semibold text-fab-bg transition-colors hover:bg-fab-gold-light disabled:opacity-50"
      >
        {saving ? "Saving..." : !hero ? "Pick a hero first" : picked.length === 0 ? "Tick the events you played it at" : `Set ${hero} for ${countEvents(picked.length)}`}
      </button>
      {note && <p role="status" className={`text-sm ${note.failed ? "text-fab-loss" : "text-fab-win"}`}>{note.text}</p>}
    </section>
  );
}
