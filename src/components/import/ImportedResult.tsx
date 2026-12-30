"use client";
/** What the player reached at an event, right after its import. The larger the event, the larger the
 *  moment: its color, its trophy, and gold leaf for the big ones. */
import type { CSSProperties, ReactNode } from "react";
import { Share2 } from "lucide-react";
import { WinBurst } from "@/components/games/fx";
import { renderTrophyDesign } from "@/components/profile/TrophyCase";
import { finishLine, grandeurOf, isBig, recordWithHero, RESULT_LABEL, type BigFinish } from "@/lib/big-finishes";
import { localDate } from "@/lib/constants";
import { eventColor } from "@/lib/event-borders";

const GOLD_LEAF = ["#f0cf6a", "#fbeec0", "#c2902f"];

/** "11–4 with Verdance, June 6" */
const details = (finish: BigFinish) => {
  const day = localDate(finish.date).toLocaleDateString("en-US", { month: "long", day: "numeric" });
  return `${recordWithHero(finish)}, ${day}`;
};

const stage = (finish: BigFinish): CSSProperties => {
  const color = eventColor(finish.eventType);
  return {
    borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
    backgroundImage: `radial-gradient(85% 75% at 50% 0%, color-mix(in srgb, ${color} 30%, transparent), transparent)`,
  };
};

const trophy = ({ eventType, result, eventName, date }: BigFinish) =>
  renderTrophyDesign(eventType, 0, result, `imported-${eventName}-${date}`.replace(/[^\w-]/g, ""), 0);

function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <button
      type="button"
      onClick={onShare}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-fab-border bg-fab-surface px-4 text-sm font-semibold text-fab-text transition-colors hover:bg-fab-surface-hover"
    >
      <Share2 aria-hidden="true" className="h-4 w-4" />
      Share
    </button>
  );
}

/** The best result of an import. A big one is what the whole page is about. */
export function BestResult({
  finish,
  onShare,
  children,
}: {
  finish: BigFinish;
  onShare?: () => void;
  /** What else there is to say about the import */
  children?: ReactNode;
}) {
  const big = isBig(finish.score);
  const grand = grandeurOf(finish);
  const color = eventColor(finish.eventType);
  const Title = big ? "h1" : "h2";
  return (
    <section
      style={stage(finish)}
      className={`relative overflow-hidden rounded-xl border bg-fab-surface px-5 text-center ${big ? "py-8" : "py-6"}`}
    >
      {big && (
        <WinBurst
          count={Math.round(34 + 40 * grand)}
          colors={finish.result === "champion" ? GOLD_LEAF : [...GOLD_LEAF, color]}
        />
      )}
      <div aria-hidden="true" className={`relative flex items-center justify-center ${big ? "h-48" : "h-28"}`}>
        <div
          className={`absolute rounded-full blur-3xl ${big ? "h-40 w-52" : "h-20 w-28"}`}
          style={{ backgroundColor: finish.result === "champion" ? GOLD_LEAF[0] : color, opacity: 0.3 + 0.25 * grand }}
        />
        {/* Not with a transform: Safari would draw it small and blow that up */}
        <div className="relative" style={{ zoom: big ? 3.1 + 0.8 * grand : 2.1 }}>
          {trophy(finish)}
        </div>
      </div>
      <Title className={`mt-4 font-bold leading-tight text-fab-text ${big ? "text-3xl sm:text-4xl" : "text-2xl"}`}>
        {finish.result === "champion" ? "Champion!" : `${RESULT_LABEL[finish.result]}!`}
      </Title>
      <p className={`mt-1 font-semibold text-fab-text ${big ? "text-xl" : "text-base"}`}>{finish.event}</p>
      <p className="mt-1 text-sm text-fab-muted">{details(finish)}</p>
      {onShare && (
        <div className="mt-4">
          <ShareButton onShare={onShare} />
        </div>
      )}
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** Every other one in a line */
export function OtherResult({ finish, onShare }: { finish: BigFinish; onShare?: () => void }) {
  return (
    <li
      style={{ borderColor: `color-mix(in srgb, ${eventColor(finish.eventType)} 40%, transparent)` }}
      className="flex items-center gap-4 rounded-lg border bg-fab-surface p-3"
    >
      <div aria-hidden="true" className="flex w-12 shrink-0 justify-center">
        {trophy(finish)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-fab-text">{finishLine(finish)}</p>
        <p className="text-sm text-fab-muted">{details(finish)}</p>
      </div>
      {onShare && <ShareButton onShare={onShare} />}
    </li>
  );
}
