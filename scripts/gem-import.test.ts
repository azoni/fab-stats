/**
 * Heroes, formats and event types as they come in from GEM. Run with
 * `tsx scripts/gem-import.test.ts`; no Firebase or browser required.
 *
 * The page below has the parts of a GEM history page the importers read. The
 * browser extension and the bookmarklet read the same parts in the browser; what
 * they send ends up in parseExtensionJson.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import heroData from "@/lib/generated/hero-data.json";
import { gzipSync } from "node:zlib";
import { parseExtensionJson, readImportLink } from "@/lib/gem-paste-import";
import { findHeroByText } from "@/lib/heroes";
import { localDateStr } from "@/lib/rolling-windows";
import { GameFormat } from "@/types";
import { parseHistoryPage } from "../netlify/functions/lib/gem-scraper";

function gemEvent({ id, title, meta, hero }: { id: string; title: string; meta: string[]; hero: string }): string {
  return `
    <div class="event" id="${id}">
      <h4 class="event__title">${title}</h4>
      <div class="event__when">Dec. 5, 2026, 11:00 AM</div>
      ${meta.map((m) => `<div class="event__meta-item"><span>${m}</span></div>`).join("")}
      <details class="event__extra-details">
        <h5>Matches</h5>
        <table>
          <thead><tr><th>Round</th><th>Opponent</th><th>Result</th></tr></thead>
          <tbody><tr><td>1</td><td>Test Player (12345678)</td><td>Win</td></tr></tbody>
        </table>
        <h5>Decklists</h5>
        <div class="decklists"><span>Classic Constructed</span><a href="#">${hero}</a></div>
      </details>
    </div>`;
}
const META = ["Dec. 5, 2026, 11:00 AM", "Some Game Store", "Armory Event", "Classic Constructed"];

test("the server reader knows every hero the site knows", () => {
  for (const { name } of heroData.heroes) {
    const html = gemEvent({ id: "1", title: "Friday Armory", meta: META, hero: name.replaceAll("&", "&amp;") });
    assert.equal(parseHistoryPage(html).events[0].hero, name);
  }
});

test("a format or type GEM shows is not taken for the store", () => {
  const read = (meta: string[]) => parseHistoryPage(gemEvent({ id: "1", title: "Night", meta, hero: "Fang" })).events[0];
  const goldenAge = read(["Golden Age", "Some Game Store", "Super Armory"]);
  assert.deepEqual([goldenAge.format, goldenAge.venue, goldenAge.eventType], ["Golden Age", "Some Game Store", "Super Armory"]);
  const commoner = read(["Commoner", "Some Game Store", "Armory Event"]);
  assert.deepEqual([commoner.format, commoner.venue, commoner.eventType], ["Commoner", "Some Game Store", "Armory"]);
  // A real store with an event type for a name stays a store.
  assert.equal(read(["Battlegrounds", "Armory Event", "Blitz"]).venue, "Battlegrounds");
});

const entry = {
  event: "Friday Armory",
  date: "2026-12-05",
  venue: "Some Game Store",
  eventType: "Armory",
  format: "Classic Constructed",
  rated: false,
  round: 1,
  opponent: "Test Player",
  opponentGemId: "12345678",
  result: "win",
  gemEventId: "1",
  extensionVersion: "2.5.0",
};
const imported = (fields: Record<string, unknown>) =>
  parseExtensionJson(JSON.stringify({ fabStatsVersion: 2, userGemId: "", matches: [{ ...entry, ...fields }] })).events[0].matches[0];

test("a hero newer than the extension is recognised from its decklist text", () => {
  const heroText = ["Classic Constructed", "Malice, Domina of the Dead", "View decklist"];
  assert.equal(imported({ hero: "Unknown", heroText }).heroPlayed, "Malice, Domina of the Dead");
  assert.equal(imported({ hero: "Unknown", heroText: ["viserai, the forsaken"] }).heroPlayed, "Viserai, the Forsaken");
});

test("the hero the extension recognised is kept", () => {
  assert.equal(imported({ hero: "Fang", heroText: ["Malice"] }).heroPlayed, "Fang");
});

test("text that is not a hero's full name stays Unknown", () => {
  assert.equal(imported({ hero: "Unknown" }).heroPlayed, "Unknown");
  assert.equal(imported({}).heroPlayed, "Unknown");
  assert.equal(imported({ hero: "Unknown", heroText: ["Bravo Smith's list", "Prism, Awak", ""] }).heroPlayed, "Unknown");
  assert.equal(imported({ hero: "Unknown", heroText: "Fang" }).heroPlayed, "Unknown");
  assert.equal(imported({ hero: "Unknown", heroText: [null, 7, "Fang"] }).heroPlayed, "Fang");
  assert.equal(findHeroByText([]), null);
});

test("the site reads the format names the importers send", () => {
  assert.equal(imported({ format: "Golden Age" }).format, GameFormat.GoldenAge);
  assert.equal(imported({ format: "Commoner" }).format, GameFormat.Other);
});

test("an event that is still running gets today's date, marked as a guess", () => {
  const { date, dateGuessed } = imported({ date: "" });
  assert.deepEqual([date, dateGuessed], [localDateStr(0), true]);
  assert.deepEqual([imported({ date: "2026-12-05" }).date, imported({ date: "2026-12-05" }).dateGuessed], ["2026-12-05", undefined]);
});

test("the address from GEM opens packed and unpacked", async () => {
  const json = JSON.stringify({ fabStatsVersion: 2, userGemId: "", matches: [{ ...entry, opponent: "Jürgen Tëst 試験", venue: "Žluťoučký kůň 🐎" }] });
  // Plain: the extension, and the bookmarklet in an old browser
  assert.equal(await readImportLink(Buffer.from(json, "utf8").toString("base64")), json);
  assert.equal(await readImportLink(gzipSync(json).toString("base64")), json);
  // A cut or damaged address is an error, not a smaller import
  await assert.rejects(readImportLink(gzipSync(json).subarray(0, 60).toString("base64")));
  await assert.rejects(readImportLink("not base64!"));
});
