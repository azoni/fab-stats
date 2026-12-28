/**
 * Deleting an account has to reach every collection that can hold something about
 * a player. New collections get a rule in firestore.rules, so this compares the
 * rules with what the deletion takes care of.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HANDLED, KEPT, nextOwner } from "../netlify/functions/lib/account-deletion";

test("every collection in the rules is deleted with the account or kept on purpose", () => {
  const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  // "    match /name/…": four spaces deep, so top-level collections only
  const collections = new Set([...rules.matchAll(/^ {4}match \/([\w-]+)\//gm)].map((m) => m[1]));
  assert.ok(collections.size > 50, `only ${collections.size} collections found in firestore.rules`);
  const forgotten = [...collections].filter((name) => !HANDLED.has(name) && !(name in KEPT));
  assert.deepEqual(forgotten, [], "add these to account-deletion.ts, or to KEPT there with the reason");
});

test("a club goes to an admin first, then to whoever joined first", () => {
  const members = [
    { id: "late", role: "member", joinedAt: "2026-05-01" },
    { id: "early", role: "member", joinedAt: "2026-01-01" },
    { id: "admin", role: "admin", joinedAt: "2026-06-01" },
  ];
  assert.equal(nextOwner(members), "admin");
  assert.equal(nextOwner(members.slice(0, 2)), "early");
  assert.equal(nextOwner(members.slice(0, 2), ["late"]), "late"); // leagues list their admins on the league
  assert.equal(nextOwner([]), undefined);
});
