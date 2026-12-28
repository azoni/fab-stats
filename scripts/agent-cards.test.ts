/**
 * The assistant's card lookup must not call a banned card legal.
 * Run with `tsx scripts/agent-cards.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { allCards, findCard } from "../netlify/functions/lib/agent/cards";

test("a banned card is not listed as legal", () => {
  const card = findCard("Ripple Away"); // banned in Classic Constructed on 2026-12-07
  assert.ok(card);
  assert.deepEqual(card.bannedFormats, ["Classic Constructed"]);
  assert.ok(!card.legalFormats.includes("Classic Constructed"));
  assert.ok(card.legalFormats.includes("Blitz"));
});

test("no card is legal and banned in the same format", () => {
  const both = allCards.filter((c) => c.bannedFormats.some((f) => c.legalFormats.includes(f)));
  assert.deepEqual(both.map((c) => c.name), []);
  assert.ok(allCards.some((c) => c.bannedFormats.length > 0));
});
