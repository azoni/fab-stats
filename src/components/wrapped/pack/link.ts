/** The player's own link to the foil. The server keeps it with its picture, which is drawn here:
 *  only a browser has the card in 3D. */
import { authFetch } from "@/lib/auth-fetch";
import type { SharedFoil } from "@/lib/wrapped-link";

const SERVER = "/.netlify/functions/wrapped-link";
/** Then the pictures have to do */
const PATIENCE_MS = 10_000;

/** Wakes the server up, so the link is there sooner. */
export const expectLink = () => void fetch(SERVER).catch(() => {});

/** Gives the foil an address. The same foil gets the same one again. */
export async function makeLink(foil: SharedFoil, picture: HTMLCanvasElement): Promise<string> {
  const answer = await authFetch(SERVER, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ foil, picture: picture.toDataURL("image/jpeg", 0.88).split(",")[1] }),
    signal: AbortSignal.timeout(PATIENCE_MS),
  });
  if (!answer.ok) throw new Error(`No link: ${answer.status}`);
  const { id } = (await answer.json()) as { id: string };
  return `${window.location.origin}/wrapped/${id}`;
}

/** Takes all of the player's links down. */
export const removeLinks = async () => (await authFetch(SERVER, { method: "DELETE" })).ok;
