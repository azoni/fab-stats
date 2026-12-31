/**
 * Only in the Firefox version, only on www.fabstats.net: passes the site's questions on to
 * background.js, and the answers back. In Chrome the site asks background.js itself.
 */
(function () {
  "use strict";
  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const { toFabStatsExtension: id, message } = event.data || {};
    if (!id) return;
    const reply = (answer) => window.postMessage({ fromFabStatsExtension: id, answer }, location.origin);
    browser.runtime.sendMessage(message).then(reply, () => reply({ error: "unreachable" }));
  });
})();
