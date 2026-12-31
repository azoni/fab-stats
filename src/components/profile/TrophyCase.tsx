"use client";

import { useState } from "react";
import type { Result } from "@/lib/big-finishes";
import type { PlayoffFinish } from "@/lib/stats";
import { localDate } from "@/lib/constants";
import { getSelectedDesign } from "@/lib/trophy-designs";
import { TrophyDesignPicker } from "./TrophyDesignPicker";
import { Palette } from "lucide-react";

// Trophy tier icons
import { WorldsGlobe, WorldsCrown, WorldsPhoenix, PTChalice, PTStandard, PTSpire, NatShield, NatEagle, NatForge, TCChalice, TCTome, TCCircle, BHAxes, BHHelm, BHGauntlet } from "./trophy-icons/TrophyTier";
// Medal tier icons
import { SDVersus, SDSwords, SDArena, BGSwords, BGShield, BGBanner } from "./trophy-icons/MedalTier";
// Badge tier icons
import { PQCompass, PQScroll, PQPack, RTNRoad, RTNStone, RTNCompass, SKShield, SKDagger, SKBolt } from "./trophy-icons/BadgeTier";
// Marble tier icons
import { OtherMarble, OtherCrystal, OtherCoin, ChRing, ChWreath, ChStar } from "./trophy-icons/MarbleTier";

type FinishTier = "badge" | "medal" | "trophy" | "marble";

const TIER_MAP: Record<string, FinishTier> = {
  // Badge tier — Tier 2 qualifiers + Tier 1
  Skirmish: "badge",
  "Road to Nationals": "badge",
  ProQuest: "badge",
  // Medal tier — Tier 2 Competitive
  Showdown: "medal",
  Battlegrounds: "medal",
  // Trophy tier — Tier 3 + Tier 4 Professional
  "Battle Hardened": "trophy",
  "The Calling": "trophy",
  Nationals: "trophy",
  "Pro Tour": "trophy",
  Worlds: "trophy",
};

const EVENT_ABBR: Record<string, string> = {
  Skirmish: "SK",
  "Road to Nationals": "RTN",
  ProQuest: "PQ",
  Showdown: "SD",
  Battlegrounds: "BG",
  "Battle Hardened": "BH",
  "The Calling": "TC",
  Nationals: "NAT",
  "Pro Tour": "PT",
  Worlds: "WLD",
  Championship: "CH",
  Other: "OTH",
};

const PLACEMENT_TEXT: Record<Result, string> = {
  champion: "1st",
  finalist: "2nd",
  top4: "T4",
  top8: "T8",
  day2: "D2",
};

const TIER_SORT: Record<FinishTier, number> = { trophy: 0, medal: 1, badge: 2, marble: 3 };
const TYPE_SORT: Record<PlayoffFinish["type"], number> = { champion: 0, finalist: 1, top4: 2, top8: 3 };

// Placement → engraved-metal ramp (top highlight → dark edge). Matches the
// heraldic material vocabulary: gold / silver / bronze, plus a cool steel for
// top 8 so it stays distinct from the silver finalist.
function col(type: Result) {
  switch (type) {
    case "champion": return { from: "#f0cf6a", to: "#7a5c18", stroke: "#5a4413", text: "#fbeec0" };
    case "finalist": return { from: "#dfe5ed", to: "#5b626e", stroke: "#3d424b", text: "#f4f7fb" };
    case "top4":     return { from: "#dca878", to: "#5a3a1c", stroke: "#3c2613", text: "#f0d3a6" };
    case "top8":     return { from: "#9fb2c4", to: "#39434f", stroke: "#283038", text: "#eef3f8" };
    // Day 2, and nothing unexpected can ever return undefined (callers read .from).
    default:         return { from: "#9fb2c4", to: "#39434f", stroke: "#283038", text: "#eef3f8" };
  }
}

// Depth shadow, not a glow — engraved metal sits with a contact shadow.
function glowFilter(type: Result) {
  return type === "champion"
    ? "drop-shadow(0 1.5px 2px rgba(0,0,0,0.5))"
    : "drop-shadow(0 1px 1.5px rgba(0,0,0,0.4))";
}

// Exports for reuse (e.g. share cards, design picker)
export { TIER_MAP, EVENT_ABBR, PLACEMENT_TEXT, col, glowFilter };
export type { FinishTier };

// ── Design rendering ──

type DesignMap = Record<string, [
  (props: { type: Result; id: string; idx?: number }) => React.JSX.Element,
  (props: { type: Result; id: string; idx?: number }) => React.JSX.Element,
  (props: { type: Result; id: string; idx?: number }) => React.JSX.Element,
]>;

const EVENT_DESIGNS: DesignMap = {
  // Trophy tier
  Worlds:            [WorldsGlobe, WorldsCrown, WorldsPhoenix],
  "Pro Tour":        [PTChalice, PTStandard, PTSpire],
  Nationals:         [NatShield, NatEagle, NatForge],
  "The Calling":     [TCChalice, TCTome, TCCircle],
  "Battle Hardened": [BHAxes, BHHelm, BHGauntlet],
  // Medal tier
  Showdown:          [SDVersus, SDSwords, SDArena],
  Battlegrounds:     [BGSwords, BGShield, BGBanner],
  // Badge tier
  ProQuest:          [PQCompass, PQScroll, PQPack],
  "Road to Nationals": [RTNRoad, RTNStone, RTNCompass],
  Skirmish:          [SKShield, SKDagger, SKBolt],
  // Marble tier
  Other:             [OtherMarble, OtherCrystal, OtherCoin],
  Championship:      [ChRing, ChWreath, ChStar],
};

/** Render a trophy design for a given event type + design index */
export function renderTrophyDesign(
  eventType: string,
  designIndex: number,
  placementType: Result,
  id: string,
  idx: number,
): React.JSX.Element {
  const designs = EVENT_DESIGNS[eventType];
  if (designs) {
    const Component = designs[designIndex] || designs[0];
    return <Component type={placementType} id={id} idx={idx} />;
  }
  // Fallback: use Other marble designs
  const fallbackDesigns = EVENT_DESIGNS.Other;
  const FallbackComponent = fallbackDesigns[designIndex] || fallbackDesigns[0];
  return <FallbackComponent type={placementType} id={id} idx={idx} />;
}

// ── TrophyCase component ──

const GROUP_LABEL: Record<PlayoffFinish["type"], string> = {
  champion: "Wins", finalist: "Finals", top4: "Top 4", top8: "Top 8",
};
// Material mids matching col() — gold / silver / bronze / steel.
const GROUP_COLOR: Record<PlayoffFinish["type"], string> = {
  champion: "#c2902f", finalist: "#9aa3b1", top4: "#a9712f", top8: "#7d96aa",
};

export function TrophyCase({
  finishes,
  trophyDesigns,
  isOwner,
  isAdmin,
  onDesignChange,
  unlockedDesignIds,
}: {
  finishes: PlayoffFinish[];
  trophyDesigns?: Record<string, number>;
  isOwner?: boolean;
  isAdmin?: boolean;
  onDesignChange?: (eventType: string, designIndex: number) => void;
  unlockedDesignIds?: ReadonlySet<string>;
}) {
  const [pickerEventType, setPickerEventType] = useState<string | null>(null);

  if (finishes.length === 0) return null;

  const sorted = [...finishes].sort((a, b) => {
    const tA = TIER_SORT[TIER_MAP[a.eventType] || "marble"];
    const tB = TIER_SORT[TIER_MAP[b.eventType] || "marble"];
    if (tA !== tB) return tA - tB;
    return TYPE_SORT[a.type] - TYPE_SORT[b.type];
  });

  const placementOrder: PlayoffFinish["type"][] = ["champion", "finalist", "top4", "top8"];
  const groups = placementOrder
    .map(type => ({ type, items: sorted.filter(f => f.type === type) }))
    .filter(g => g.items.length > 0);

  let idx = 0;

  return (
    <>
      <div className="bg-fab-surface/50 border border-fab-border rounded-lg px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] text-fab-muted uppercase tracking-wider font-medium">Trophy Case</p>
          <div className="flex items-center gap-2">
            {isOwner && onDesignChange && (
              <button
                onClick={() => {
                  // Open picker for the first trophy's event type
                  const first = sorted[0]?.eventType;
                  if (first) setPickerEventType(first);
                }}
                className="flex items-center gap-1 text-[10px] text-fab-dim hover:text-fab-gold transition-colors px-1.5 py-0.5 rounded hover:bg-fab-gold/10"
                title="Customize trophy designs"
              >
                <Palette className="w-3 h-3" />
                <span>Customize</span>
              </button>
            )}
            <p className="text-[10px] text-fab-dim">{finishes.length} finish{finishes.length !== 1 ? "es" : ""}</p>
          </div>
        </div>
        <div className="space-y-2">
          {groups.map((g) => (
            <div key={g.type} className="relative">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: GROUP_COLOR[g.type] }}>
                  {GROUP_LABEL[g.type]}
                </span>
                <span className="text-[9px] text-fab-dim">({g.items.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5 items-end">
                {g.items.map((f) => {
                  const abbr = EVENT_ABBR[f.eventType] || f.eventType.slice(0, 3).toUpperCase();
                  const id = `tc${idx}`;
                  const i = idx++;
                  const designIndex = getSelectedDesign(f.eventType, trophyDesigns);
                  const date = (() => { try { return localDate(f.eventDate).toLocaleDateString("en-US", { month: "short", year: "numeric" }); } catch { return ""; } })();
                  return (
                    <div
                      key={`${f.eventName}-${f.eventDate}-${i}`}
                      className="group flex flex-col items-center cursor-pointer md:relative"
                      onClick={() => { if (isOwner) setPickerEventType(f.eventType); }}
                    >
                      {/* On phones it belongs to the whole group: over a trophy at the edge, a long
                          name would make the page wider than the screen, even while it's unseen */}
                      <div className="absolute bottom-full mb-1 px-2 py-1 rounded bg-fab-bg border border-fab-border shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-20 max-md:inset-x-0 max-md:mx-auto max-md:w-fit md:left-1/2 md:-translate-x-1/2 md:whitespace-nowrap">
                        <p className="text-[10px] font-semibold text-fab-text">{f.eventName}</p>
                        <p className="text-[9px] text-fab-dim">{PLACEMENT_TEXT[f.type]} place{date ? ` — ${date}` : ""}</p>
                      </div>
                      {renderTrophyDesign(f.eventType, designIndex, f.type, id, i)}
                      <span className="text-[8px] text-fab-dim font-medium mt-0.5 leading-none">{abbr}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Design picker modal */}
      {pickerEventType && onDesignChange && (
        <TrophyDesignPicker
          trophyDesigns={trophyDesigns}
          isAdmin={isAdmin}
          unlockedDesignIds={unlockedDesignIds}
          highlightEventType={pickerEventType}
          onSelect={(eventType, index) => {
            onDesignChange(eventType, index);
          }}
          onClose={() => setPickerEventType(null)}
        />
      )}
    </>
  );
}
