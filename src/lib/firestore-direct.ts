import { Timestamp } from "firebase/firestore";
import { app, auth } from "./firebase";

/** A value as the database sends it: { stringValue: "…" }, { arrayValue: { values: […] } } */
type Sent = Record<string, unknown>;
type Row = { document?: { name: string; fields?: Record<string, Sent> }; error?: unknown };

/** After this long without an answer, Firestore's client takes over. */
const PATIENCE = 12_000;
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

/**
 * All documents of a collection, those with the highest `orderBy` first, with one plain request.
 *
 * Firestore's client does a lot more: it goes through what it keeps on the device before it asks,
 * and stores the answer there again. For 600 matches a phone is busy with that for three seconds.
 * The price: changes that still wait on the device are missing here (see unsent.ts). And whatever
 * is out of the ordinary is an error, so that the caller asks the client after all.
 */
export async function readCollection(
  path: string,
  orderBy: string,
): Promise<(Record<string, unknown> & { id: string })[]> {
  const user = auth.currentUser;
  if (!user) throw new Error("Nobody is signed in");
  const token = await user.getIdToken();
  const [, parent, collectionId] = path.match(/^(.+)\/([^/]+)$/)!;

  const given = new AbortController();
  let limit = setTimeout(() => given.abort(), PATIENCE);
  try {
    const answer = await fetch(
      `https://firestore.googleapis.com/v1/projects/${app.options.projectId}/databases/(default)/documents/${parent}:runQuery`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            orderBy: [{ field: { fieldPath: orderBy }, direction: "DESCENDING" }],
          },
        }),
        signal: given.signal,
      },
    );
    if (!answer.ok) throw new Error(`The database answered ${answer.status}`);
    clearTimeout(limit);
    limit = setTimeout(() => given.abort(), DOWNLOAD);
    const rows = (await answer.json()) as Row[];
    if (rows.some((row) => row.error)) throw new Error("The list broke off");
    return rows.flatMap(({ document }) =>
      document
        ? [{ ...plainFields(document.fields), id: document.name.slice(document.name.lastIndexOf("/") + 1) }]
        : [],
    );
  } finally {
    clearTimeout(limit);
  }
}
