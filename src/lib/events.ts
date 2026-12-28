import type { EventStats, MatchRecord } from "@/types";
import { eventFinish, getEventType, isRatedMatch } from "@/lib/stats";
import { FINISH_LABEL } from "@/lib/placements";

export type EventTier = "battlegrounds" | "battle-hardened" | "calling" | "nationals" | "pro-tour" | "worlds";

export interface EventBadge {
  tier: EventTier;
  tierLabel: string;
  city: string;
  eventName: string;
  date: string;
  bestFinish?: string;
}

const TIER_ORDER: Record<EventTier, number> = {
  worlds: 6,
  "pro-tour": 5,
  nationals: 4,
  calling: 3,
  "battle-hardened": 2,
  battlegrounds: 1,
};

const EVENT_TYPE_TO_TIER: Record<string, { tier: EventTier; label: string }> = {
  "Worlds": { tier: "worlds", label: "Worlds" },
  "Pro Tour": { tier: "pro-tour", label: "Pro Tour" },
  "Nationals": { tier: "nationals", label: "Nationals" },
  "The Calling": { tier: "calling", label: "The Calling" },
  "Battle Hardened": { tier: "battle-hardened", label: "Battle Hardened" },
  "Battlegrounds": { tier: "battlegrounds", label: "Battlegrounds" },
};

// ── LSS Event Tiers (higher number = more prestigious) ──

export const EVENT_TIER_MAP: Record<string, number> = {
  "Worlds": 4, "Pro Tour": 4,
  "Nationals": 3, "The Calling": 3, "Battle Hardened": 3,
  "Road to Nationals": 2, "Battlegrounds": 2, "Showdown": 2, "ProQuest": 2,
  "Skirmish": 1, "Super Armory": 1, "Armory": 1, "On Demand": 1, "Pre-Release": 1,
  "Practice": 0,
};

export function getEventTier(eventType: string): number {
  return EVENT_TIER_MAP[eventType] ?? 0;
}

/** The Tier filter on the dashboard, profile and team pages: "all", "rated",
 *  "unrated" or a tier number. */
export function matchesTierFilter(match: MatchRecord, tier: string): boolean {
  if (tier === "all") return true;
  if (tier === "rated") return isRatedMatch(match);
  if (tier === "unrated") return !isRatedMatch(match);
  return getEventTier(getEventType(match)) === Number(tier);
}

export const TIER_LABELS: Record<number, string> = {
  4: "Tier 4",
  3: "Tier 3",
  2: "Tier 2",
  1: "Tier 1",
  0: "Other",
};

function extractCity(eventName: string, tierLabel: string): string {
  // Try common separators: "Battle Hardened: Seattle", "Battle Hardened - Seattle", "Battle Hardened Seattle"
  const prefixes = [tierLabel + ":", tierLabel + " -", tierLabel];
  for (const prefix of prefixes) {
    if (eventName.toLowerCase().startsWith(prefix.toLowerCase())) {
      const rest = eventName.slice(prefix.length).trim();
      if (rest) return rest;
    }
  }
  return eventName;
}

export function computeEventBadges(eventStats: EventStats[]): EventBadge[] {
  const badges: EventBadge[] = [];

  for (const event of eventStats) {
    const eventType = event.eventType || "Other";
    const tierInfo = EVENT_TYPE_TO_TIER[eventType];
    if (!tierInfo) continue;
    // Unrated events should not count as major events
    if (!event.rated) continue;

    const city = extractCity(event.eventName, tierInfo.label);

    const finish = eventFinish(event);

    badges.push({
      tier: tierInfo.tier,
      tierLabel: tierInfo.label,
      city,
      eventName: event.eventName,
      date: event.eventDate,
      bestFinish: finish ? FINISH_LABEL[finish] : undefined,
    });
  }

  // Sort: highest tier first, then newest date first
  badges.sort((a, b) => {
    const tierDiff = TIER_ORDER[b.tier] - TIER_ORDER[a.tier];
    if (tierDiff !== 0) return tierDiff;
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  return badges;
}
