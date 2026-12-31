/** The player whose page the server has just sent, if guests may see them. It writes who it is into
 *  the page (netlify/edge-functions/og-rewrite.ts), so that nobody has to look the username up. */
export function playerInPage(username: string): { uid: string; displayName: string } | undefined {
  if (typeof document === "undefined") return;
  const written = document.getElementById("player-in-page")?.textContent;
  if (!written) return;
  const player = JSON.parse(written) as { uid: string; username: string; displayName: string };
  // It stays in the head when the visitor goes on to another player
  return player.username === username.toLowerCase() ? player : undefined;
}
