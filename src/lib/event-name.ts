/**
 * Event names, the same however a match was imported.
 *
 * GEM event names sometimes arrive abbreviated ("PQ", "RtN"). The extension and paste
 * parsers expand these, the CSV parser stores them raw, so the SAME event can carry
 * different names. Whatever compares two records of one match goes through
 * `eventNameKey`. Dependency-free, because it's imported almost everywhere.
 */
const EVENT_ABBREVIATIONS: Record<string, string> = {
  "rtn": "Road to Nationals",
  "pq": "ProQuest",
  "bh": "Battle Hardened",
  "upf": "Ultimate Pit Fight",
};

/** Expand known abbreviations in event names. Idempotent (expanded forms contain
 *  no abbreviation whole-words, so re-applying is a no-op). */
export function expandEventName(name: string): string {
  const lowerFull = name.trim().toLowerCase();
  if (EVENT_ABBREVIATIONS[lowerFull]) return EVENT_ABBREVIATIONS[lowerFull];
  let result = name;
  for (const [abbr, expanded] of Object.entries(EVENT_ABBREVIATIONS)) {
    result = result.replace(new RegExp("\\b" + abbr + "\\b", "gi"), expanded);
  }
  return result;
}

/** For comparing: abbreviations expanded, no differences in capitals or spaces. */
export function eventNameKey(name: string): string {
  return expandEventName(name).toLowerCase().replace(/\s+/g, " ").trim();
}
