/**
 * Which way from GEM the import page offers: it goes by what the browser says about itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readDevice, storeFor } from "../src/lib/device";

const look = (userAgent: string, maxTouchPoints = 0) => {
  const device = readDevice({ userAgent, maxTouchPoints });
  return [device.type, device.apple ? "apple" : "", device.browser, storeFor(device) ?? "no store"]
    .filter(Boolean)
    .join(" ");
};

const WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const BLINK = "AppleWebKit/537.36 (KHTML, like Gecko)";

test("computers get the store that fits their browser", () => {
  const windows = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${BLINK} Chrome/143.0.0.0 Safari/537.36`;
  assert.equal(look(windows), "computer chrome chrome");
  // A touch screen doesn't make a laptop a tablet
  assert.equal(look(windows, 10), "computer chrome chrome");
  assert.equal(look(`${windows} Edg/143.0.0.0`), "computer edge chrome");
  assert.equal(look(`${windows} OPR/125.0.0.0`), "computer chrome chrome");
  assert.equal(
    look("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0"),
    "computer firefox firefox",
  );
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
  assert.equal(look(`${mac} ${BLINK} Chrome/143.0.0.0 Safari/537.36`), "computer chrome chrome");
  assert.equal(look(`${mac} ${WEBKIT} Version/26.1 Safari/605.1.15`), "computer safari no store");
});

test("iPhones and iPads", () => {
  const iphone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${WEBKIT}`;
  assert.equal(look(`${iphone} Version/26.1 Mobile/15E148 Safari/604.1`, 5), "phone apple safari no store");
  assert.equal(look(`${iphone} CriOS/143.0.7499.38 Mobile/15E148 Safari/604.1`, 5), "phone apple chrome no store");
  // An iPad says it's a Mac
  const ipad = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/26.1 Safari/605.1.15`;
  assert.equal(look(ipad, 5), "tablet apple safari no store");
});

test("Android", () => {
  const phone = `Mozilla/5.0 (Linux; Android 10; K) ${BLINK}`;
  assert.equal(look(`${phone} Chrome/143.0.0.0 Mobile Safari/537.36`, 5), "phone chrome no store");
  assert.equal(look(`${phone} Chrome/143.0.0.0 Safari/537.36`, 5), "tablet chrome no store");
  assert.equal(
    look("Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", 5),
    "phone firefox no store",
  );
});

test("other browsers and apps on phones aren't taken for Chrome or Safari", () => {
  const iphone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${WEBKIT}`;
  const android = "Mozilla/5.0 (Linux; Android 15; SM-S921B Build/AP3A.240905.015.A2; wv)";
  for (const userAgent of [
    `${iphone} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`,
    `${iphone} Version/26.0 EdgiOS/143.0.3650.75 Mobile/15E148 Safari/605.1.15`,
    `${iphone} Version/26.1 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`,
    `${iphone} Mobile/15E148 Instagram 408.0.0.20.79 (iPhone16,1; iOS 18_7; en_US)`,
    `Mozilla/5.0 (Linux; Android 10; K) ${BLINK} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 10; K) ${BLINK} Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`,
    `${android} ${BLINK} Version/4.0 Chrome/143.0.7499.34 Mobile Safari/537.36`,
    `${android} ${BLINK} Version/4.0 Chrome/143.0.7499.34 Mobile Safari/537.36 Instagram 408.0.0.51.78 Android`,
  ])
    assert.match(look(userAgent, 5), /^phone (apple )?other no store$/, userAgent);
});
