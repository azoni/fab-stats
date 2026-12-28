import type { User } from "firebase/auth";

/** Deletes the signed-in player's account and everything the site keeps about them.
 *  The server does it (netlify/functions/delete-account.mts), because the rules
 *  don't let a browser delete every record. It asks for a sign-in from the last
 *  few minutes, and it can be repeated if it was interrupted. */
export async function deleteAccount(user: User): Promise<void> {
  const res = await fetch("/.netlify/functions/delete-account", {
    method: "POST",
    headers: { authorization: `Bearer ${await user.getIdToken(true)}` },
  });
  if (!res.ok) throw new Error(`Deleting the account failed (${res.status}).`);
}
