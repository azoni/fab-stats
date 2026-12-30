/**
 * What a phone hands to its share sheet. An iPhone takes title and text as things of
 * their own beside the picture, and then some apps leave the picture out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { canShareImages, copyImage, shareImage } from "../src/lib/share-image";

const SAFARI = "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1";
const IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${SAFARI} Mobile/15E148 Safari/604.1`;
const MAC = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI} Safari/605.1.15`;
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const picture = new Blob(["picture"], { type: "image/png" });
const words = { fileName: "year.png", shareTitle: "2026 Wrapped", shareText: "Open yours: fabstats.net/wrapped" };

/** A browser that keeps what it's given to share */
function browser(userAgent: string, more: object = {}) {
  const shared: ShareData[] = [];
  const share = async (data: ShareData) => void shared.push(data);
  const value = { userAgent, maxTouchPoints: 0, canShare: () => true, share, ...more };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value });
  return shared;
}

test("iPhones and iPads get the picture alone", async () => {
  // An iPad says it's a Mac
  for (const [userAgent, maxTouchPoints] of [
    [IPHONE, 5],
    [MAC, 5],
  ] as const) {
    const shared = browser(userAgent, { maxTouchPoints });
    assert.ok(canShareImages());
    assert.equal(await shareImage(picture, words), true);
    assert.deepEqual(Object.keys(shared[0]), ["files"]);
    assert.equal(shared[0].files![0].name, "year.png");
    assert.equal(shared[0].files![0].type, "image/png");
  }
});

test("Android gets the picture with its text", async () => {
  const shared = browser(ANDROID, { maxTouchPoints: 5 });
  assert.ok(canShareImages());
  assert.equal(await shareImage(picture, words), true);
  assert.equal(shared[0].text, words.shareText);
  assert.equal(shared[0].files!.length, 1);
});

test("computers copy and save instead", () => {
  // A laptop with a touch screen is still a computer
  for (const [userAgent, maxTouchPoints] of [
    [WINDOWS, 10],
    [MAC, 0],
  ] as const) {
    browser(userAgent, { maxTouchPoints });
    assert.equal(canShareImages(), false);
  }
  browser(ANDROID, { canShare: undefined });
  assert.equal(canShareImages(), false);
});

test("closing the share sheet is an answer, not opening is none", async () => {
  const refuse = (name: string) => ({ share: () => Promise.reject(new DOMException("", name)) });
  browser(IPHONE, refuse("AbortError"));
  assert.equal(await shareImage(picture, words), true);
  browser(IPHONE, refuse("NotAllowedError"));
  assert.equal(await shareImage(picture, words), false);
});

test("a browser that can't copy pictures says so", async () => {
  browser(WINDOWS);
  assert.equal(await copyImage(picture), false);
});
