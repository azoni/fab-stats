/** Keep a shard comfortably under Firestore's 1 MiB document limit. */
const SHARD_BYTES = 800_000;

/** Rows as JSON arrays that each fit in one document. Always at least one. */
export function packShards(rows: readonly unknown[]): string[] {
  const shards: string[] = [];
  let parts: string[] = [];
  let bytes = 1; // "["
  for (const row of rows) {
    const s = JSON.stringify(row);
    const len = Buffer.byteLength(s, "utf8") + 1;
    if (parts.length > 0 && bytes + len > SHARD_BYTES) {
      shards.push(`[${parts.join(",")}]`);
      parts = [];
      bytes = 1;
    }
    parts.push(s);
    bytes += len;
  }
  if (parts.length > 0 || shards.length === 0) shards.push(`[${parts.join(",")}]`);
  return shards;
}
