declare global {
  interface Window {
    /** The last button that was pressed too early, and a way to stop looking for more */
    fabEarly?: { button?: HTMLButtonElement; stop: () => void };
  }
}

/**
 * The script in the head of every page that remembers a button pressed before the page's code
 * runs. components/layout/EarlyTaps.tsx presses it again once the page can react.
 *
 * React listens on the document. So this looks before React, at the window, and right behind
 * it, at the <html> element. A button that React knows carries a mark (__reactProps…): if it
 * has one behind React, React has just dealt with the click. If React knows the page but can't
 * run it yet, it stops the event, and nothing arrives there.
 */
export const REMEMBER_EARLY_TAPS = `(function () {
var html = document.documentElement, early;
function button(e) { return e.target.closest && e.target.closest("button") }
function known(b) { return Object.keys(b).some(function (k) { return k.indexOf("__reactProps") === 0 }) }
function keep(b) {
if (early.button) early.button.removeAttribute("data-tapped");
early.button = b;
if (b) b.setAttribute("data-tapped", "");
}
function before(e) { var b = button(e); if (b) keep(known(b) ? undefined : b) }
function behind(e) { var b = button(e); if (b && b === early.button && known(b)) keep() }
addEventListener("click", before, true);
html.addEventListener("click", behind, true);
early = window.fabEarly = { stop: function () {
removeEventListener("click", before, true);
html.removeEventListener("click", behind, true);
} };
})()`;
