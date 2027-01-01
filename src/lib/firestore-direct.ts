import { Timestamp } from "firebase/firestore";
import { app, auth } from "./firebase";

/** A value as the database sends it: { stringValue: "…" }, { arrayValue: { values: […] } } */
type Sent = Record<string, unknown>;
type Row = { document?: { name: string; fields?: Record<string, Sent> }; error?: unknown };

/** After this long without an answer, Firestore's client takes over. */
const PATIENCE = 8_000;
/** A long list on a slow line may take its time, but not forever. */
const DOWNLOAD = 45_000;

function plainValue(sent: Sent): unknown {
  const [kind] = Object.keys(sent);
  const value = sent[kind];
  switch (kind) {
    case "stringValue":
    case "booleanValue":
    case "nullValue":
      return value;
    case "integerValue":
    case "doubleValue":
      return Number(value);
    case "timestampValue":
      return Timestamp.fromMillis(Date.parse(value as string));
    case "arrayValue":
      return ((value as { values?: Sent[] }).values ?? []).map(plainValue);
    case "mapValue":
      return plainFields((value as { fields?: Record<string, Sent> }).fields);
    default:
      throw new Error(`Can't read a ${kind}`);
  }
}

export function plainFields(fields: Record<string, Sent> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([name, sent]) => [name, plainValue(sent)]));
}

/** One question to the database, as the signed-in player or as a guest. Anything but a proper answer
 *  is an error. */
async function ask<T>(path: string, question?: object): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const given = new AbortController();
  let limit = setTimeout(() => given.abort(), PATIENCE);
  try {
    const answer = await fetch(
      `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents/${path}`,
      {
        // A guest's question has to be as plain as this, or it's not the one og-rewrite.ts has asked already
        ...(token && { headers: { Authorization: `Bearer ${token}` } }),
        signal: given.signal,
        ...(question && { method: "POST", body: JSON.stringify(question) }),
      },
    );
    if (!answer.ok) throw new Error(`The database answered ${answer.status}`);
    clearTimeout(limit);
    limit = setTimeout(() => given.abort(), DOWNLOAD);
    return (await answer.json()) as T;
  } finally {
    clearTimeout(limit);
  }
}

/*
 * The two below read what a page needs before it can show anything, with one plain request each.
 *
 * Firestore's client does a lot more: it has to start up, goes through what it keeps on the device
 * before it asks, and stores the answer there again. For 600 matches a phone is busy with that for
 * three seconds. The price: changes that still wait on the device are missing here (see unsent.ts).
 * And whatever is out of the ordinary is an error, so that the caller asks the client after all.
 */

/** One document. That there is none is an error, too: nobody should conclude that from one look. */
export async function readDocument(path: string): Promise<Record<string, unknown>> {
  return plainFields((await ask<NonNullable<Row["document"]>>(path)).fields);
}

/** All documents of a collection, or only the first ones. Those with the highest `orderBy` come first. */
export async function readCollection(
  path: string,
  orderBy: string,
  limit?: number,
): Promise<(Record<string, unknown> & { id: string })[]> {
  const [, parent, collectionId] = path.match(/^(.+)\/([^/]+)$/)!;
  const rows = await ask<Row[]>(`${parent}:runQuery`, {
    structuredQuery: {
      from: [{ collectionId }],
      orderBy: [{ field: { fieldPath: orderBy }, direction: "DESCENDING" }],
      limit,
    },
  });
  if (rows.some((row) => row.error)) throw new Error("The list broke off");
  return rows.flatMap(({ document }) =>
    document ? [{ ...plainFields(document.fields), id: document.name.slice(document.name.lastIndexOf("/") + 1) }] : [],
  );
}
