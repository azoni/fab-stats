/**
 * What kind of event a match belongs to, from the event's name and GEM's own type.
 * No imports, so the site and the server functions share these rules.
 */

/** Every type an event can have, in the order menus show them */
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

/** Road to Nationals the way stores write it: "Roads to Nationals 2026", "ROAD TO
 *  THE NATIONALS", "Road 2 Nationals", "Road to Nats", "RtN2026", "Camino a Nacionales". */
const ROAD_TO_NATIONALS = /\broad\w?\s*(?:to|2)\s*(?:\S+\s+){0,2}na[tci]|camino al? nacional|\brtn(?=\b|\d)/i;

/** Events that lead up to a major and are never the major itself: "World Championship
 *  Qualifier", "WCQ - Nationals", "Last Chance Qualifier", "Pro Tour Invitational". */
const LEADS_TO_A_MAJOR = /\bqualif|\b[lw]cq\b|\bpti\b|\bpro(?:fessional)? tour(?:nament)? invita/i;

/** Competitive event types ordered by prestige (lowest first).
 *  When an event name contains multiple keywords (e.g. side events at major
 *  tournaments), we pick the LOWEST tier — "Battle Hardened at Worlds" is a
 *  Battle Hardened, not a Worlds event. */
const COMPETITIVE_EVENT_TYPES: [RegExp, string][] = [
  [/super armory|super armorys/i, "Super Armory"],
  [/skirmish/i, "Skirmish"],
  // Must stay ABOVE the Nationals row so a RTN event isn't caught as a full Nationals.
  [ROAD_TO_NATIONALS, "Road to Nationals"],
  [/proquest|pro quest|\bpq\b/i, "ProQuest"],
  [/showdown/i, "Showdown"],
  [/battle ?ground/i, "Battlegrounds"],
  [/battle hardened|\bbh\b/i, "Battle Hardened"],
  [/\bcalling\b/i, "The Calling"],
  // National championships — English "National(s)" + localized spellings so a
  // country's Nationals classifies (and unlocks its achievements) regardless of
  // language: es/pt "Nacional(es)/Nacionais", it "Nazionale". (fr/de "National"
  // shares the English spelling and is already covered.)
  [/\bnational|\bnacional|\bnacionais|\bnazionale/i, "Nationals"],
  // Above the Pro Tour row, or "Path to the Pro Tour" would be one.
  [/path to.*(pro tour)|convention.*5k|\bldxp\b/i, "Path to Pro Tour"],
  [/pro tour/i, "Pro Tour"],
  [/worlds|world championship/i, "Worlds"],
];

/** The big official events. A top finish at one of these earns its own trophy,
 *  so nothing may count as one just because of its name. */
export const MAJOR_EVENT_TYPES: ReadonlySet<string> = new Set([
  "Worlds",
  "Pro Tour",
  "Path to Pro Tour",
  "The Calling",
  "Nationals",
  "Battle Hardened",
  "Battlegrounds",
]);

const SIDE_EVENT_NAME = /\bdouble prizes?\b|\bpromo\b|\bside ?events?\b/i;

/** Side events at a major carry its name ("Calling Seattle - Promo Silver Age
 *  Double Prizes") but are not the major. GEM files most of them as On Demand;
 *  the words above cover imports that came without GEM's own type. A Calling itself
 *  starts on Saturday, so one named after Friday is a side event too. */
function isSideEvent(namedType: string, name: string, gemType = ""): boolean {
  return MAJOR_EVENT_TYPES.has(namedType)
    && (/on demand/i.test(gemType) || SIDE_EVENT_NAME.test(name) || (namedType === "The Calling" && /\bfri(?:day)?\b/i.test(name)));
}

/** Find the lowest-prestige competitive event type that matches the text. An event
 *  that only leads up to a major counts as a lower type it names ("Pro Quest London
 *  Qualifier"), never as the major. A side event keeps the major it is part of, which
 *  isSideEvent then sorts out. */
export function classifyCompetitiveEvent(text: string): string | null {
  const isQualifier = LEADS_TO_A_MAJOR.test(text) && !/\bside ?events?\b/i.test(text);
  for (const [pattern, type] of COMPETITIVE_EVENT_TYPES) {
    if (pattern.test(text) && !(isQualifier && MAJOR_EVENT_TYPES.has(type))) return type;
  }
  return null;
}

export function guessEventTypeFromNotes(notes: string): string {
  const lower = notes.toLowerCase();
  // Local/casual events — always win (super armory before armory)
  if (lower.includes("world premiere")) return "Pre-Release";
  if (lower.includes("pre release") || lower.includes("pre-release")) return "Pre-Release";
  if (/super armory|super armorys/i.test(lower)) return "Super Armory";
  if (lower.includes("armory")) return "Armory";
  if (lower.includes("on demand")) return "On Demand";
  if (lower.includes("practice")) return "Practice";
  // Competitive events — pick lowest prestige when multiple match
  const competitive = classifyCompetitiveEvent(lower);
  if (competitive) return isSideEvent(competitive, lower) ? "On Demand" : competitive;
  if (lower.includes("championship") || lower.includes("invitation") || lower.includes("invitational")) return "Championship";
  return "Other";
}

/** Derive the best event type from both the explicit eventType and the event name.
 *  Event names like "Calling Seattle - Battle Hardened..." should be "Battle Hardened"
 *  even if the eventType was set to something else by the import source.
 *  When multiple competitive keywords appear, the lowest-prestige one wins
 *  (side events at major tournaments carry the parent name). */
export function refineEventType(eventType: string, eventName: string): string {
  const lower = eventName.toLowerCase();
  // Local/casual events — these always win (super armory before armory)
  if (/super armory|super armorys/i.test(lower)) return "Super Armory";
  if (lower.includes("armory")) return "Armory";
  if (lower.includes("world premiere")) return "Pre-Release";
  if (lower.includes("pre-release") || lower.includes("prerelease")) return "Pre-Release";
  // Competitive events — pick lowest prestige when multiple match
  const competitive = classifyCompetitiveEvent(lower);
  // GEM's own "Road to Nationals" beats a name that only says "Nationals" ("Celly's
  // Return to Nationals"), or nothing about the event at all.
  if (ROAD_TO_NATIONALS.test(eventType) && (!competitive || competitive === "Nationals")) return "Road to Nationals";
  if (competitive) return isSideEvent(competitive, lower, eventType) ? "On Demand" : competitive;
  // GEM files some qualifiers under the major they lead to
  if (LEADS_TO_A_MAJOR.test(lower) && MAJOR_EVENT_TYPES.has(eventType)) return "Other";
  // Fall back to provided eventType (don't promote random "invitational" / "championship" store events)
  return eventType;
}
