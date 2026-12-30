/**
 * With how many pixels the Wrapped pack is drawn on slow and on fast devices.
 * Run with `tsx scripts/pack-sharpness.test.ts`; no Firebase or browser required.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Sharpness } from "@/components/wrapped/pack/sharpness";

const phone = () => new Sharpness(2, 390, 844);

/** Draws for some seconds on a device that needs this long for a picture. Returns the changes. */
function draw(sharpness: Sharpness, seconds: number, msAt: (ratio: number, picture: number) => number): number[] {
  const changes: number[] = [];
  for (let t = 0, n = 0; t < seconds * 1000; n++) {
    const ms = msAt(sharpness.ratio, n);
    t += ms;
    if (sharpness.took(ms)) changes.push(sharpness.ratio);
  }
  return changes;
}

test("a fast device keeps every pixel", () => {
  const s = phone();
  assert.deepEqual(
    draw(s, 60, () => 16.7),
    [],
  );
  assert.equal(s.ratio, 2);
});

test("a single hitch changes nothing, not even right at the start or after a break", () => {
  const s = phone();
  assert.deepEqual(
    draw(s, 60, (_, n) => (n === 0 || n === 100 || n === 101 || n === 500 ? 900 : 16.7)),
    [],
  );
});

test("a slow device draws fewer pixels, but not a coarse year card", () => {
  const s = phone();
  const slow = (ratio: number) => 16 * ratio * ratio;
  assert.deepEqual(draw(s, 20, slow), [1.5, 1]);
  assert.equal(s.enter("end"), true);
  assert.equal(s.ratio, 2);
  assert.deepEqual(draw(s, 20, slow), [1.5]);
  assert.equal(s.enter("end"), false);
  // Opened again: as it was found out before
  assert.equal(s.enter("moving"), true);
  assert.equal(s.ratio, 1);
});

test("a phone that saves its battery stays sharp: fewer pixels don't help it", () => {
  const s = phone();
  assert.deepEqual(
    draw(s, 60, () => 33.3),
    [1.5, 2],
  );
  // And nobody has to find that out twice
  assert.equal(s.enter("end"), false);
  assert.deepEqual(
    draw(s, 60, () => 33.3),
    [],
  );
});

test("a very large screen has no pixels to spare", () => {
  const s = new Sharpness(1, 3840, 2160);
  assert.equal(s.ratio, 1);
  assert.deepEqual(
    draw(s, 20, () => 50),
    [],
  );
  assert.equal(s.enter("end"), false);
  assert.deepEqual(
    draw(s, 20, () => 50),
    [],
  );
  const zoomed = new Sharpness(1.25, 3072, 1728);
  zoomed.enter("end");
  assert.deepEqual(
    draw(zoomed, 20, () => 50),
    [],
  );
});

test("an ordinary monitor gets a finer picture than it has pixels, as long as it keeps up", () => {
  assert.equal(new Sharpness(1, 1920, 1080).ratio, 1.5);
  assert.equal(new Sharpness(1.25, 1536, 864).ratio, 1.5);
  const slow = new Sharpness(1, 1920, 1080);
  slow.enter("end");
  assert.deepEqual(
    draw(slow, 20, (ratio) => 16 * ratio * ratio),
    [1],
  );
});
