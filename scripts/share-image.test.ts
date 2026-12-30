/**
 * What a phone hands to its share sheet. An iPhone takes a text as a thing of its own
 * beside the picture or the link, and then some apps leave the other one out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyImage, hasShareSheet, shareImage, shareLink } from "../src/lib/share-image";

const SAFARI = "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1";
const IPHONE = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${SAFARI} Mobile/15E148 Safari/604.1`;
const MAC = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI} Safari/605.1.15`;
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

const picture = new Blob(["picture"], { type: "image/png" });
const words = { fileName: "year.png", shareTitle: "2026 Wrapped", shareText: "Open yours: fabstats.net/wrapped" };
const link = { title: "2026 Wrapped", text: "My 2026", url: "https://www.fabstats.net/wrapped/rin-a1b2c3" };

/** A browser that keeps what it's given to share */
function browser(userAgent: string, more: object = {}) {
  const shared: ShareData[] = [];
  const share = async (data: ShareData) => void shared.push(data);
  const value = { userAgent, maxTouchPoints: 0, share, ...more };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value });
  return shared;
}

test("iPhones and iPads get the picture alone, and the link without a text", async () => {
  // An iPad says it's a Mac
  for (const [userAgent, maxTouchPoints] of [
    [IPHONE, 5],
    [MAC, 5],
  ] as const) {
    const shared = browser(userAgent, { maxTouchPoints });
    assert.ok(hasShareSheet());
    assert.equal(await shareImage(picture, words), true);
    assert.deepEqual(Object.keys(shared[0]), ["files"]);
    assert.equal(shared[0].files![0].name, "year.png");
    assert.equal(shared[0].files![0].type, "image/png");
    assert.equal(await shareLink(link), true);
    assert.deepEqual(shared[1], { title: link.title, url: link.url });
  }
});

test("Android gets the text along with both", async () => {
  const shared = browser(ANDROID, { maxTouchPoints: 5 });
  assert.ok(hasShareSheet());
  assert.equal(await shareImage(picture, words), true);
  assert.equal(shared[0].text, words.shareText);
  assert.equal(shared[0].files!.length, 1);
  assert.equal(await shareLink(link), true);
  assert.deepEqual(shared[1], link);
});

test("computers copy and save instead", () => {
  // A laptop with a touch screen is still a computer
  for (const [userAgent, maxTouchPoints] of [
    [WINDOWS, 10],
    [MAC, 0],
  ] as const) {
    browser(userAgent, { maxTouchPoints });
    assert.equal(hasShareSheet(), false);
  }
  // As in the browser inside of some apps
  browser(ANDROID, { share: undefined });
  assert.equal(hasShareSheet(), false);
});

test("closing the share sheet is an answer, not opening is none", async () => {
  const refuse = (name: string) => ({ share: () => Promise.reject(new DOMException("", name)) });
  browser(IPHONE, refuse("AbortError"));
  assert.equal(await shareImage(picture, words), true);
  browser(IPHONE, refuse("NotAllowedError"));
  assert.equal(await shareImage(picture, words), false);
  assert.equal(await shareLink(link), false);
});

test("a browser that can't copy pictures says so", async () => {
  browser(WINDOWS);
  assert.equal(await copyImage(picture), false);
});
