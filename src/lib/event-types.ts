import type { MatchRecord } from "@/types";
import { MAJOR_EVENT_TYPES, refineEventType, guessEventTypeFromNotes } from "./stats";
import { splitNotes } from "./match-notes";

export const EVENT_TYPES = [
  "Armory",
  "Super Armory",
  "Skirmish",
  "ProQuest",
  "Showdown",
  "Battlegrounds",
  "Road to Nationals",
  "Battle Hardened",
  "The Calling",
  "Nationals",
  "Path to Pro Tour",
  "Pro Tour",
  "Worlds",
  "Pre-Release",
  "On Demand",
  "Practice",
  "Championship",
  "Other",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/** Major event types — users cannot upgrade into these, or an override becomes a
 *  self-serve major top-8. */
export function isMajorEventType(eventType: string): boolean {
  return MAJOR_EVENT_TYPES.has(eventType);
}

/**
 * Compute the auto-classified event type (ignoring any user override).
 * Used to determine what transitions the restriction logic should allow.
 */
export function getOriginalEventType(match: MatchRecord): string {
  const eventName = splitNotes(match.notes).event;
  if (match.eventType) return refineEventType(match.eventType, eventName);
  if (match.notes) return guessEventTypeFromNotes(match.notes);
  return "Other";
}

/**
 * Get the list of event types a user is allowed to change TO,
 * given the event's original (auto-classified) type.
 *
 * Rules:
 * - Cannot upgrade a minor event into a major type (prevents abuse)
 * - Can downgrade a major event to any type
 * - Can freely change between minor types
 */
export function getAllowedEventTypes(originalType: string): string[] {
  const currentIsMajor = isMajorEventType(originalType);

  return EVENT_TYPES.filter((candidate) => {
    if (candidate === originalType) return false;
    if (!currentIsMajor && isMajorEventType(candidate)) return false;
    return true;
  });
}
