/**
 * Matches a signed-out visitor has ready to import. sessionStorage (tab-scoped,
 * like lib/return-to) carries them through /login and /setup, back to the
 * import page. The browser extension sends them only once, in the URL.
 */
const KEY = "fab-pending-import";

export function savePendingImport(data: unknown): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(data));
  } catch {}
}

/** Reads the waiting matches and removes them. */
export function takePendingImport<T>(): T | null {
  try {
    const saved = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    return null;
  }
}
