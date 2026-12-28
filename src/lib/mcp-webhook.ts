/** The events netlify/functions/ecosystem-log.mts knows. */
type EcosystemEvent =
  | "page_view_summary"
  | "match_logged"
  | "matches_imported"
  | "minigame_completed"
  | "fabstats_activity";

/** Fire-and-forget: tell the activity feed that something happened, never who did it. */
export function logToEcosystem(type: EcosystemEvent, count?: number) {
  fetch("/.netlify/functions/ecosystem-log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, count }),
  }).catch(() => {});
}
