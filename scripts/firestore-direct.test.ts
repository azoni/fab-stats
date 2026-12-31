/**
 * Reading a list straight from the database (src/lib/firestore-direct.ts), and the marks for
 * changes that only Firestore's client knows (src/lib/unsent.ts).
 *
 * Usage:  npx tsx --test scripts/firestore-direct.test.ts
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { clearMarksWhen, hasUnsentChanges, sent } from "../src/lib/unsent";

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo";

const MATCHES = "projects/demo/databases/(default)/documents/users/wren/matches/";

/** The database's answer to the next question, and what was asked */
async function ask(answer: unknown, status = 200) {
  const { readCollection } = await import("../src/lib/firestore-direct");
  const { auth } = await import("../src/lib/firebase");
  Object.defineProperty(auth, "currentUser", { configurable: true, value: { getIdToken: async () => "token" } });
  let asked: { url: string; init: RequestInit } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    asked = { url, init };
    return new Response(JSON.stringify(answer), { status });
  }) as typeof fetch;
  return { list: readCollection("users/wren/matches", "createdAt"), asked: () => asked! };
}

test("a match arrives as it was saved", async () => {
  const { list, asked } = await ask([
    {
      document: {
        name: `${MATCHES}m1`,
        fields: {
          heroPlayed: { stringValue: "Fang, Dracai of Blades" },
          rated: { booleanValue: true },
          turn: { integerValue: "7" },
          rating: { doubleValue: 1612.5 },
          venue: { nullValue: null },
          tags: { arrayValue: { values: [{ stringValue: "a" }, { integerValue: "2" }] } },
          none: { arrayValue: {} },
          extra: { mapValue: { fields: { deep: { mapValue: {} } } } },
          // Some old copies have a name inside, too: the document's own name counts
          id: { stringValue: "old" },
        },
      },
      readTime: "2026-12-31T00:00:00Z",
    },
    { document: { name: `${MATCHES}m2` } },
  ]);
  assert.deepEqual(await list, [
    {
      heroPlayed: "Fang, Dracai of Blades",
      rated: true,
      turn: 7,
      rating: 1612.5,
      venue: null,
      tags: ["a", 2],
      none: [],
      extra: { deep: {} },
      id: "m1",
    },
    { id: "m2" },
  ]);
  assert.match(asked().url, /\/projects\/demo\/databases\/\(default\)\/documents\/users\/wren:runQuery$/);
  assert.equal(new Headers(asked().init.headers).get("Authorization"), "Bearer token");
  assert.deepEqual(JSON.parse(asked().init.body as string).structuredQuery, {
    from: [{ collectionId: "matches" }],
    orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
  });
});

test("a time becomes the same thing that Firestore's client makes of it", async () => {
  const { list } = await ask([
    { document: { name: `${MATCHES}m1`, fields: { at: { timestampValue: "2026-12-30T20:00:00.250Z" } } } },
  ]);
  const { at } = (await list)[0] as unknown as { at: { toDate(): Date } };
  assert.equal(at.constructor.name, "Timestamp");
  assert.equal(at.toDate().toISOString(), "2026-12-30T20:00:00.250Z");
});

test("no matches is an answer, too", async () => {
  const { list } = await ask([{ readTime: "2026-12-31T00:00:00Z" }]);
  assert.deepEqual(await list, []);
});

test("half a list, a refusal, or an unknown kind of value is an error and not a shorter list", async () => {
  const m1 = { document: { name: `${MATCHES}m1` } };
  await assert.rejects((await ask([m1, { error: { code: 13 } }])).list, /broke off/);
  await assert.rejects((await ask({ error: {} }, 403)).list, /403/);
  await assert.rejects(
    (await ask([{ document: { name: "m1", fields: { x: { bytesValue: "AA" } } } }])).list,
    /bytesValue/,
  );
});

/** The browser's storage: what is kept there are its own keys */
class Kept {
  [key: string]: unknown;
  setItem(key: string, value: string) {
    this[key] = value;
  }
  removeItem(key: string) {
    delete this[key];
  }
}

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: new Kept() });
});

test("a change is marked until it's through, or refused", async () => {
  let arrive = (_: string) => {};
  const first = sent(new Promise<string>((resolve) => (arrive = resolve)));
  const second = sent(Promise.reject(new Error("refused")));
  assert.equal(hasUnsentChanges(), true);
  await assert.rejects(second, /refused/);
  assert.equal(hasUnsentChanges(), true, "the first one is still on its way");
  arrive("saved");
  assert.equal(await first, "saved");
  assert.equal(hasUnsentChanges(), false);
});

test("marks of an earlier visit go once nothing waits any more, and new ones stay", async () => {
  localStorage.setItem("fab-unsent-1-2", "1");
  localStorage.setItem("fab-theme", "leyline");
  let through = () => {};
  const cleared = clearMarksWhen(new Promise<void>((resolve) => (through = resolve)));
  assert.equal(hasUnsentChanges(), true);
  void sent(new Promise(() => {}));
  through();
  await cleared;
  assert.ok(!("fab-unsent-1-2" in localStorage));
  assert.equal(hasUnsentChanges(), true, "the change made meanwhile is still marked");
  assert.ok("fab-theme" in localStorage);
});
