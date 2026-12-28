/** The committed card and hero lists, including the hero names inside the browser
 *  extension and the bookmarklet, match the installed card package. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("npx tsx scripts/gen-card-manifests.ts was run after the last change", () => {
  const run = spawnSync(process.execPath, ["--import", "tsx", "scripts/gen-card-manifests.ts", "--check"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});
