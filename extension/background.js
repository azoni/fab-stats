/**
 * Lets www.fabstats.net read the player's own pages on GEM.
 *
 * GEM shows a history only to the player who is signed in, in their own browser. So when a
 * player has turned on updates on fabstats.net, or asks for their matches there, the site
 * asks here for a page, and this fetches it with the sign-in the browser has anyway. The
 * sign-in itself (cookies, password) never leaves GEM.
 *
 * No other site gets an answer, and there is one only for these three parts of GEM.
 */
const SITE = "https://www.fabstats.net";
const GEM = "https://gem.fabtcg.com";
const READABLE = /^\/profile\/(history|player|report)\//;

async function readPage(path) {
  const address = new URL(path, GEM);
  if (address.origin !== GEM || !READABLE.test(address.pathname)) return { error: "not-allowed" };
  const response = await fetch(address.href, { credentials: "include", signal: AbortSignal.timeout(25000) });
  // Whoever isn't signed in is sent to GEM's front page
  if (!READABLE.test(new URL(response.url).pathname)) return { error: "signed-out" };
  if (!response.ok) return { error: "gem", status: response.status };
  return { html: await response.text() };
}

/** Somebody came over from the site only to sign in: closes that tab and shows the one they came from. */
async function goBack({ id, openerTabId }) {
  if (openerTabId === undefined) return chrome.tabs.update(id, { url: SITE + "/" });
  await chrome.tabs.update(openerTabId, { active: true });
  await chrome.tabs.remove(id);
}

/** Returns true when the answer comes later. */
function answer(message, sender, reply) {
  const from = sender.origin || (sender.url && new URL(sender.url).origin);
  // signed-in.js, on GEM's own page
  if (from === GEM && message?.ask === "back" && sender.tab) void goBack(sender.tab);
  if (from !== SITE || !message) return false;
  if (message.ask === "hello") {
    reply({ version: chrome.runtime.getManifest().version });
    return false;
  }
  if (message.ask !== "page" || typeof message.path !== "string") return false;
  readPage(message.path).then(reply, () => reply({ error: "unreachable" }));
  return true;
}

// Chrome: the site asks directly (externally_connectable in the manifest).
// Firefox has no such thing: there, firefox/bridge.js on the site passes the questions on.
if (chrome.runtime.onMessageExternal) chrome.runtime.onMessageExternal.addListener(answer);
chrome.runtime.onMessage.addListener(answer);
