/**
 * Somebody came over from www.fabstats.net only to sign in. The link there says so in the
 * address, and GEM keeps that through its sign-in. Now that they are signed in, this shows the
 * way back. It takes a click, because browsers ask right here whether to save the password.
 */
(function () {
  "use strict";
  if (new URLSearchParams(location.search).get("from") !== "fabstats") return;

  const bar = document.createElement("div");
  bar.id = "fab-stats-signed-in";
  Object.assign(bar.style, {
    position: "fixed",
    top: "16px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: "99999",
    boxSizing: "border-box",
    maxWidth: "calc(100vw - 32px)",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px 18px",
    padding: "12px 14px 12px 20px",
    background: "rgb(20, 20, 40)",
    border: "1px solid rgba(96, 165, 250, 0.5)",
    borderRadius: "12px",
    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.45)",
    color: "#e8e8f0",
    font: "600 15px/1.4 system-ui, -apple-system, sans-serif",
  });

  const text = document.createElement("span");
  text.textContent = "You're signed in at GEM.";

  const back = document.createElement("a");
  back.href = "https://www.fabstats.net/";
  back.textContent = "Back to FaB Stats";
  Object.assign(back.style, {
    padding: "10px 18px",
    background: "linear-gradient(135deg, #3b82f6, #2563eb)",
    borderRadius: "8px",
    color: "#ffffff",
    fontWeight: "800",
    textDecoration: "none",
    whiteSpace: "nowrap",
  });
  back.addEventListener("click", (event) => {
    // background.js shows the tab they came from. If it's gone, this stays an ordinary link.
    chrome.runtime.sendMessage({ ask: "back" });
    event.preventDefault();
  });

  bar.append(text, back);
  document.body.append(bar);
})();
