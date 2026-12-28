"use client";
import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { HeroSelect } from "@/components/heroes/HeroSelect";
import { useMatches } from "@/hooks/useMatches";
import { groupByOpponent, normalizeOpponentName } from "@/lib/opponent-groups";
import { MatchResult, GameFormat } from "@/types";
import { EVENT_TYPES } from "@/lib/event-types";
import { localDateStr } from "@/lib/rolling-windows";
import { toast } from "sonner";

export function MatchForm() {
  const router = useRouter();
  const { addMatch, matches } = useMatches();
  const [heroPlayed, setHeroPlayed] = useState("");
  const [opponentHero, setOpponentHero] = useState("");
  const [opponentName, setOpponentName] = useState("");
  const [heroAutoFilled, setHeroAutoFilled] = useState(false);
  const [result, setResult] = useState<MatchResult>(MatchResult.Win);
  const [format, setFormat] = useState<GameFormat>(GameFormat.Blitz);
  const [eventType, setEventType] = useState("Practice");
  const [goingFirst, setGoingFirst] = useState<boolean | undefined>(undefined);
  const [date, setDate] = useState(localDateStr(0));
  const [matchNotes, setMatchNotes] = useState("");
  const [error, setError] = useState("");

  // Map normalized opponent names to their most recently played hero
  const opponentHeroMap = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...matches].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    for (const m of sorted) {
      const name = m.opponentName ? normalizeOpponentName(m.opponentName) : "";
      if (name && !map.has(name) && m.opponentHero && m.opponentHero !== "Unknown") {
        map.set(name, m.opponentHero);
      }
    }
    return map;
  }, [matches]);

  // Everyone played before, the most frequent first
  const earlierOpponents = useMemo(
    () => [
      ...new Set(
        groupByOpponent(matches)
          .filter((g) => g.name !== "Unknown")
          .sort((a, b) => b.matches.length - a.matches.length)
          .map((g) => g.name)
      ),
    ],
    [matches]
  );

  // Track whether the user has manually picked a hero
  const userPickedHero = useRef(false);

  // Auto-fill opponent hero when name matches a previous opponent
  useEffect(() => {
    if (userPickedHero.current) return;
    const name = opponentName.trim() ? normalizeOpponentName(opponentName) : "";
    if (!name) return;
    const previousHero = opponentHeroMap.get(name);
    if (previousHero) {
      setOpponentHero(previousHero);
      setHeroAutoFilled(true);
    }
  }, [opponentName, opponentHeroMap]);

  async function saveMatch(): Promise<boolean> {
    setError("");
    if (!heroPlayed) {
      setError("Please select your hero.");
      return false;
    }
    if (!opponentHero) {
      setError("Please select opponent's hero.");
      return false;
    }
    // AWAIT the write — firing and claiming success let a permission/quota
    // failure silently drop the match behind a green toast.
    try {
      await addMatch({
        date,
        heroPlayed,
        opponentHero,
        opponentName: opponentName.trim() || undefined,
        result,
        format,
        eventType: eventType || "Practice",
        goingFirst,
        matchNotes: matchNotes.trim() || undefined,
        source: "manual",
      });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the match — try again.");
      return false;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await saveMatch()) router.push("/matches");
  }

  // Session logging: keep hero/format/date/opponent, clear the per-game bits,
  // stay on the form — logging a 5-game testing session used to mean five
  // trips back through /matches/new with everything re-picked.
  async function handleLogAnother() {
    if (!(await saveMatch())) return;
    toast.success("Match logged — form kept for the next one.");
    setResult(MatchResult.Win);
    setMatchNotes("");
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-4">
      {error && (
        <div className="bg-fab-loss/10 border border-fab-loss/30 text-fab-loss rounded-md px-4 py-2 text-sm">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-fab-border bg-fab-surface/85 p-4">
        <div className="flex flex-col gap-1 border-b border-fab-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-black text-fab-text">Practice Match</p>
            <p className="mt-1 text-xs text-fab-muted">Manual logs default to Practice so casual testing stays separate from imported events.</p>
          </div>
          <span className="inline-flex w-fit rounded-full border border-fab-border bg-fab-bg/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-fab-gold">
            Manual Entry
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-fab-muted mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-fab-bg border border-fab-border rounded-md px-3 py-2 text-fab-text text-sm outline-none focus:border-fab-gold/50"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-fab-muted mb-1">Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as GameFormat)}
              className="w-full bg-fab-bg border border-fab-border rounded-md px-3 py-2 text-fab-text text-sm outline-none focus:border-fab-gold/50"
            >
              {Object.values(GameFormat).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-fab-border bg-fab-surface/85 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <HeroSelect
            label="Your Hero"
            value={heroPlayed}
            onChange={setHeroPlayed}
            format={format}
          />

          <HeroSelect
            label="Opponent's Hero"
            value={opponentHero}
            onChange={(hero) => {
              setOpponentHero(hero);
              userPickedHero.current = true;
              setHeroAutoFilled(false);
            }}
            format={format}
          />
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-fab-muted mb-1" htmlFor="opponent-name">
            Opponent Name (optional)
          </label>
          <input
            id="opponent-name"
            type="text"
            list="earlier-opponents"
            autoComplete="off"
            value={opponentName}
            onChange={(e) => setOpponentName(e.target.value)}
            placeholder="e.g. John, Player123"
            className="w-full bg-fab-bg border border-fab-border rounded-md px-3 py-2 text-fab-text text-sm outline-none focus:border-fab-gold/50 placeholder:text-fab-dim"
          />
          <datalist id="earlier-opponents">
            {earlierOpponents.map((name) => <option key={name} value={name} />)}
          </datalist>
          {heroAutoFilled && opponentHero && (
            <p className="text-xs text-fab-dim mt-1">
              Auto-filled hero: {opponentHero}
              <button
                type="button"
                onClick={() => { setOpponentHero(""); setHeroAutoFilled(false); userPickedHero.current = false; }}
                className="ml-2 text-fab-gold hover:underline"
              >
                Clear
              </button>
            </p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-fab-border bg-fab-surface/85 p-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div>
            <label className="block text-sm font-medium text-fab-muted mb-2">Result</label>
            <div className="flex gap-2">
              {[
                { value: MatchResult.Win, label: "Win", color: "bg-fab-win" },
                { value: MatchResult.Loss, label: "Loss", color: "bg-fab-loss" },
                { value: MatchResult.Draw, label: "Draw", color: "bg-fab-draw" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setResult(opt.value)}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-semibold transition-all border ${
                    result === opt.value
                      ? `${opt.color} text-white border-transparent`
                      : "bg-fab-bg text-fab-muted border-fab-border hover:border-fab-muted"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-fab-muted mb-2">Turn Order</label>
            <div className="flex gap-2">
              {([
                { value: true, label: "First", active: "bg-blue-500/20 text-blue-300 border-blue-400/50" },
                { value: false, label: "Second", active: "bg-purple-500/20 text-purple-300 border-purple-400/50" },
                { value: undefined, label: "Not Sure", active: "bg-fab-bg text-fab-text border-fab-border" },
              ] as const).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setGoingFirst(opt.value)}
                  className={`flex-1 py-2 px-3 rounded-md text-sm font-semibold transition-all border ${
                    goingFirst === opt.value
                      ? opt.active
                      : "bg-fab-bg text-fab-muted border-fab-border hover:border-fab-muted"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-fab-muted mb-1">Event Type</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="w-full bg-fab-bg border border-fab-border rounded-md px-3 py-2 text-fab-text text-sm outline-none focus:border-fab-gold/50"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-fab-muted mb-1">
              Notes (optional)
            </label>
            <textarea
              value={matchNotes}
              onChange={(e) => setMatchNotes(e.target.value)}
              placeholder="Sideboard notes, matchup takeaways, etc."
              rows={3}
              className="w-full bg-fab-bg border border-fab-border rounded-md px-3 py-2 text-fab-text text-sm outline-none focus:border-fab-gold/50 placeholder:text-fab-dim resize-none"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          className="flex-1 py-3 rounded-lg font-black bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors"
        >
          Log Match
        </button>
        <button
          type="button"
          onClick={handleLogAnother}
          className="flex-1 py-3 rounded-lg font-black bg-fab-surface border border-fab-border text-fab-text hover:border-fab-gold/40 transition-colors"
        >
          Log &amp; Add Another
        </button>
      </div>
    </form>
  );
}
