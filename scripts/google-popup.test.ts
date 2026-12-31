import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";

/**
 * src/lib/firebase.ts keeps Firebase from loading Google's pop-up frame with every page. It uses two
 * names for that which Firebase doesn't document. If an update of Firebase changes them, signing in
 * with Google could stop working on phones, or every page there gets slow again.
 */
test("Firebase still knows the two names that src/lib/firebase.ts relies on", () => {
  const root = dirname(createRequire(import.meta.url).resolve("@firebase/auth/package.json"));
  const entry = readFileSync(join(root, "dist/esm/index.js"), "utf8");
  const code = readFileSync(join(root, "dist/esm", entry.match(/index-\w+\.js/)![0]), "utf8");

  const frame = code.slice(code.indexOf("class BrowserPopupRedirectResolver"));
  assert.match(frame, /^ {4}_initialize\(auth\) \{/m);
  assert.match(frame, /^ {4}get _shouldInitProactively\(\) \{/m);
  assert.match(code, /if \(this\._popupRedirectResolver\?\._shouldInitProactively\)/);
  // One instance per class, made without arguments: that's how firebase.ts gets hold of it
  assert.match(code, /instance = new cls\(\);/);
});
