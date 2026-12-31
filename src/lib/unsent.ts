/**
 * Changes of the player's own matches and profile that the database hasn't confirmed yet.
 *
 * Without a connection, Firestore's client keeps them on the device and sends them on the next
 * visit. Until then nobody else knows them: what comes straight from the database
 * (firestore-direct.ts) would lack them, and the player would log a match a second time.
 */
const MARK = "fab-unsent-";

function marks(): string[] {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(MARK));
  } catch {
    return []; // No storage: then Firestore can't keep anything either
  }
}

/** Is a change still on its way, from this tab, another one, or an earlier visit? */
export const hasUnsentChanges = () => marks().length > 0;

/** Waits for a change like `await` does, and leaves a mark on the device until it's through or refused. */
export async function sent<T>(change: Promise<T>): Promise<T> {
  const mark = MARK + crypto.getRandomValues(new Uint32Array(2)).join("-");
  try {
    localStorage.setItem(mark, "1");
  } catch {}
  try {
    return await change;
  } finally {
    try {
      localStorage.removeItem(mark);
    } catch {}
  }
}

/** Takes away the marks there are now, once `through` says that nothing waits any more. */
export async function clearMarksWhen(through: Promise<void>): Promise<void> {
  const old = marks();
  await through;
  for (const mark of old) localStorage.removeItem(mark);
}
