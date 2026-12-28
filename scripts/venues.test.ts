/**
 * What the site takes for a place, and what for a store. All names are made up.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGemPaste } from "../src/lib/gem-paste-import";
import { normalizeVenueName, sanitizeVenueForWrite, slugifyStoreName, storeName, storeSlugs } from "../src/lib/venue-normalize";

test("names of stores stay, however they are spelled", () => {
  for (const name of [
    "Haven Card Hall",
    "3 Sisters Games",
    "52 Decks",
    "Casual Knights Cards and Games",
    "Blitzkrieg Hobby Cellar",
    "Miramar Games",
    "Battlegrounds",
    "Bring It Back Games",
    "From the Example Vault Games (closed)",
    "Good Game!",
    "Il Rifugio del Drago Rosso",
    "Haus der Spiele im Zentrum",
    "Casa do Jogo na Praia",
    "Location: Haven Card Hall, Main Street 4",
    "The Weekly Example Events",
    "Sam's Armory Event",
    "Example Ltd.",
    "カードショップ見本",
  ]) {
    assert.equal(normalizeVenueName(name), name);
    assert.equal(storeName(name), name);
  }
});

test("what organisers write next to an event is no place", () => {
  for (const text of [
    "4x Cold Foil Promo Cards",
    "1st Place: Random Drop Gold Foil Card",
    "TOP4：Channel Mount Heroic",
    "- 1 young hero card",
    "Friday",
    "Friday 17:00",
    "7:30 PM Start",
    "30 Mar",
    "March 30th, 2026",
    "2026-03-30",
    "30.03.2026",
    "2026년 4월 26일",
    "Classic Constructed",
    "Not Rated",
    "24 Players",
    "3-1",
    "$10 entry",
    "Price: free",
    "Store Hours:",
    "in store",
    "Sign up in store or call us",
    "Players will receive 8 Booster Packs",
    "Come and join us, all players are welcome!",
    "Anmeldung bitte bis Freitag im Store",
    "Living Legend! Please check the website for card legality",
    "THE CALLING!!!",
    "https://example.com/event",
    "example.com/event",
    "AE",
    "",
  ]) {
    assert.equal(normalizeVenueName(text), "", text);
    assert.equal(sanitizeVenueForWrite(text), undefined, text);
  }
  assert.equal(normalizeVenueName(undefined), "");
});

test("a GEM ID behind the name: a store keeps its name, a player is no place", () => {
  assert.equal(normalizeVenueName("Haven Card Hall (12345678)"), "Haven Card Hall");
  assert.equal(normalizeVenueName("Haven (12345678)"), "Haven");
  assert.equal(normalizeVenueName("Café Example (12345678)"), "Café Example");
  assert.equal(normalizeVenueName("Sam Example (12345678)"), "");
});

test("an event's title stays with the match but is no store", () => {
  for (const title of [
    "Armory Event",
    "Weekly Armory",
    "Friday Night Blitz",
    "Armory NOV No 3",
    "12th EX Armory October",
    "Season Three Skirmish",
    "Skirmish Season 10",
    "Pro Quest Example City",
    "Road to Nationals Example City",
    "Battle Hardened: Example City 2026",
    "Super Slam Prerelease",
    "Haven Card Hall 12/03/2026",
  ]) {
    assert.equal(normalizeVenueName(title), title);
    assert.equal(storeName(title), "", title);
  }
});

test("a store's address: accents and case don't matter, other scripts count", () => {
  assert.equal(slugifyStoreName("Café  Example & Co."), "cafexampleco");
  assert.equal(slugifyStoreName("見本カード"), "見本カード");
  assert.notEqual(slugifyStoreName("GOOD GAME 東見本店"), slugifyStoreName("GOOD GAME 西見本店"));
  assert.deepEqual(storeSlugs(["Haven Card Hall", "haven card-hall", "Armory Event", "", "見本カード"]), ["havencardhall", "見本カード"]);
});

test("a pasted history finds the store, whatever stands around it", () => {
  const event = (lines: string[]) => {
    const [found] = parseGemPaste([...lines, "1\tSam Example (12345678)\tWin"].join("\n")).events;
    return [found.eventName, found.venue, found.format];
  };
  const day = "March 7, 2026";
  assert.deepEqual(event(["Armory Event", "Miramar Games", day, "Classic Constructed"]), ["Armory Event", "Miramar Games", "Classic Constructed"]);
  assert.deepEqual(event(["Armory Event", "Blitzkrieg Hobby Cellar", day, "Classic Constructed"]), ["Armory Event", "Blitzkrieg Hobby Cellar", "Classic Constructed"]);
  assert.deepEqual(event(["Armory Event", "Casual Knights", day, "Silver Age"]), ["Armory Event", "Casual Knights", "Silver Age"]);
  assert.deepEqual(event(["Armory Event", "Players will receive 8 Booster Packs", "Haven Card Hall", day, "Blitz"]), ["Armory Event", "Haven Card Hall", "Blitz"]);
  assert.deepEqual(event(["Armory Event", day, "Friday 17:00", "Haven Card Hall", "Blitz"]), ["Armory Event", "Haven Card Hall", "Blitz"]);
  assert.deepEqual(event(["Blitz Skirmish", "Haven Card Hall", day, "Blitz"]), ["Blitz Skirmish", "Haven Card Hall", "Blitz"]);
});
