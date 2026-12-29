(function () {
  "use strict";

  var HISTORY = "https://gem.fabtcg.com/profile/history/";

  var scriptEl = document.getElementById("fab-stats-bookmarklet");
  if (scriptEl) scriptEl.remove();

  // It reads GEM's pages with the player's own sign-in, which only works from there
  if (location.hostname !== "gem.fabtcg.com") {
    window.location.href = HISTORY;
    return;
  }
  // A second tap while it's still reading
  if (document.getElementById("fab-stats-sync")) return;

  // ── Known Heroes ──
  var KNOWN_HEROES = new Set([
    // BEGIN hero names (written by scripts/gen-card-manifests.ts, don't edit by hand)
    "Arakni", "Arakni, 5L!p3d 7hRu 7h3 cR4X", "Arakni, Huntsman", "Arakni, Marionette",
    "Arakni, Solitary Confinement", "Arakni, Web of Deceit", "Aurora", "Aurora, Emissary of Lightning",
    "Aurora, Legacy of Tempest", "Aurora, Shooting Star", "Azalea", "Azalea, Ace in the Hole",
    "Azalea, Ace of Spades", "Azalea, Lone Vigilante", "Baalghor, Omen of the End", "Babaza",
    "Babaza, Bloodbeat Heartfather", "Benji, the Piercing Wind", "Betsy", "Betsy, Skin in the Game",
    "Blaze, Firemind", "Bolfar, Bear Hands", "Boltyn", "Bravo", "Bravo, Flattering Showman", "Bravo, Showstopper",
    "Bravo, Star of the Show", "Brevant, Civic Protector", "Briar", "Briar, Warden of Thorns", "Brutus, Summa Rudis",
    "Chane", "Chane, Bound by Shadow", "Cindra", "Cindra, Dracai of Retribution", "Dash", "Dash I/O",
    "Dash, Database", "Dash, Inventor Extraordinaire", "Data Doll MKII", "Dorinthea", "Dorinthea Ironsong",
    "Dorinthea, Quicksilver Prodigy", "Dr. Mortimer", "Dr. Mortimer, Blight of the Pits", "Dromai",
    "Dromai, Ash Artist", "Emperor, Dracai of Aesir", "Enigma", "Enigma, Ledger of Ancestry", "Enigma, New Moon",
    "Fai", "Fai, Rising Rebellion", "Fang", "Fang, Dracai of Blades", "Fightmaster Kox", "Florian",
    "Florian, Rotwood Harbinger", "Frankie, Make Ends Meat", "Genis Wotchuneed", "Gravy Bones",
    "Gravy Bones, Shipwrecked Looter", "Groundbreaker Crix", "Hala", "Hala, Bladesaint of the Vow", "Huxley",
    "Huxley, Racketeer", "Ira, Crimson Haze", "Ira, Scarlet Revenger", "Iyslander", "Iyslander, Stormbind",
    "Jarl Vetreiði", "Kano", "Kano, Dracai of Aether", "Kassai", "Kassai of the Golden Sand",
    "Kassai, Cintari Sellsword", "Katsu", "Katsu, the Wanderer", "Kavdaen, Trader of Skins", "Kayo",
    "Kayo, Armed and Dangerous", "Kayo, Berserker Runt", "Kayo, Strong-arm", "Kayo, Underhanded Cheat",
    "Killjoy, the Crooked Blade", "Levia", "Levia, Shadowborn Abomination", "Lexi", "Lexi, Livewire",
    "Lyath Goldmane", "Lyath Goldmane, Vile Savant", "Malice", "Malice, Domina of the Dead", "Marlynn",
    "Marlynn, Treasure Hunter", "Maxx 'The Hype' Nitro", "Maxx Nitro", "Melody, Sing-along", "Min, Genius",
    "Min, Half-Genius", "Min, Half-Mad", "Min, Mad", "Mortimer, Living Virus", "Nuu", "Nuu, Alluring Desire",
    "Oldhim", "Oldhim, Grandfather of Eternity", "Olympia", "Olympia, Prized Fighter", "Oscilio",
    "Oscilio, Constella Intelligence", "Oscilio, Forked Continuum", "Oscilio, Scion of the Third Age", "Pleiades",
    "Pleiades, Superstar", "Prism", "Prism, Advent of Thrones", "Prism, Awakener of Sol",
    "Prism, Sculptor of Arc Light", "Professor Teklovossen", "Puffin", "Puffin, Hightail", "Reya, the Unyielding",
    "Rhinar", "Rhinar, Reckless Rampage", "Riptide", "Riptide, Lurker of the Deep", "Ruu'di, Gem Keeper",
    "Scurv, Stowaway", "Ser Boltyn, Breaker of Dawn", "Shiyana, Diamond Gemini", "Squizzy & Floof",
    "Taipanis, Dracai of Judgement", "Taylor", "Teklovossen", "Teklovossen, Esteemed Magnate", "Terra",
    "The Librarian, Magister of History", "Theryon, Magister of Justice", "Tuffnut", "Tuffnut, Bumbling Hulkster",
    "Uzuri", "Uzuri, Switchblade", "Valda Brightaxe", "Valda, Seismic Impact", "Verdance",
    "Verdance, Thorn of the Rose", "Victor Goldmane", "Victor Goldmane, High and Mighty",
    "Victor Goldmane, Match Fixer", "Viserai", "Viserai, Between Worlds", "Viserai, Rune Blood",
    "Viserai, the Forsaken", "Viserai, Usurper", "Vyle", "Vyle, Catalyst of Collapse", "Vynnset",
    "Vynnset, Iron Maiden", "Yoji, Royal Protector", "Yorick, Weaver of Tales", "Zane, Broadly Beloved", "Zen",
    "Zen, Tamer of Purpose", "Zuul", "Zuul, Clubcaste", "Zyggy", "Zyggy Starlight", "α-01, First Cogwarden",
    // END hero names
  ]);

  // ── Known Formats ──
  var KNOWN_FORMATS = [
    "Classic Constructed","Silver Age","Blitz","Draft","Sealed","Clash","Ultimate Pit Fight","Living Legend",
    "Golden Age","Commoner",
  ];
  var FORMAT_ALIASES = {
    "booster draft": "Draft",
    "sealed deck": "Sealed",
    "living legend": "Living Legend",
  };

  // ── Helpers ──

  function parseDate(text) {
    if (!text) return "";
    var cleaned = text.replace(/,?\s*\d{1,2}:\d{2}\s*(AM|PM)?\s*$/i, "").trim();
    var normalized = cleaned.replace(/(\w{3})\.\s/, "$1 ");
    // UTC, or the date slips back a day everywhere east of Greenwich
    var d = new Date(normalized + " UTC");
    if (!isNaN(d.getTime())) return d.toISOString().split("T")[0];
    return "";
  }

  function guessEventType(text) {
    var lower = text.toLowerCase();
    if (/super armory/i.test(lower)) return "Super Armory";
    if (/armory/i.test(lower)) return "Armory";
    if (/pre.?release/i.test(lower)) return "Pre-Release";
    if (/on demand/i.test(lower)) return "On Demand";
    if (/skirmish/i.test(lower)) return "Skirmish";
    if (/road to nationals?|\brtn\b/i.test(lower)) return "Road to Nationals";
    if (/pro\s*quest|\bpq\b/i.test(lower)) return "ProQuest";
    if (/battle hardened|\bbh\b/i.test(lower)) return "Battle Hardened";
    if (/\bcalling\b/i.test(lower)) return "The Calling";
    if (/\bnationals?\b/i.test(lower)) return "Nationals";
    if (/pro tour/i.test(lower)) return "Pro Tour";
    if (/\bpti\b|professional tournament invit/i.test(lower)) return "PTI";
    if (/worlds|world championship/i.test(lower)) return "Worlds";
    return "";
  }

  function getEventTier(eventType) {
    switch (eventType) {
      case "Armory": case "Super Armory": case "On Demand": case "Pre-Release": return "casual";
      case "Skirmish": case "Road to Nationals": case "ProQuest": case "PTI": return "competitive";
      case "Battle Hardened": case "The Calling": case "Nationals": case "Pro Tour": case "Worlds": return "professional";
      default: return "";
    }
  }

  function classifyMetaItems(items, fallbackDate) {
    var meta = { date: "", venue: "", eventType: "", format: "", rated: false, xpModifier: 0 };
    var dateRegex = /(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}/i;
    var shortDateRegex = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+\d{1,2},?\s+\d{4}/i;
    var unmatched = [];

    for (var i = 0; i < items.length; i++) {
      var text = items[i];
      if (dateRegex.test(text) || shortDateRegex.test(text)) { if (!meta.date) meta.date = parseDate(text); continue; }
      var trimmed = text.trim();
      var trimmedLower = trimmed.toLowerCase();
      var fmt = KNOWN_FORMATS.find(function(f) { return f.toLowerCase() === trimmedLower; });
      if (fmt) { meta.format = fmt; continue; }
      if (FORMAT_ALIASES[trimmedLower]) { meta.format = FORMAT_ALIASES[trimmedLower]; continue; }
      if (/^\s*Rated\s*$/i.test(text)) { meta.rated = true; continue; }
      if (/^\s*Not Rated\s*$/i.test(text) || /^\s*Unrated\s*$/i.test(text)) { meta.rated = false; continue; }
      var xpMatch = text.match(/XP Modifier:\s*(\d+)/i);
      if (xpMatch) { meta.xpModifier = parseInt(xpMatch[1]); continue; }
      var et = guessEventType(text);
      if (et) { meta.eventType = et; continue; }
      unmatched.push(text);
    }

    for (var j = 0; j < unmatched.length; j++) {
      var t = unmatched[j].trim();
      if (t.length >= 2 && t.length < 150 && !/^\d+$/.test(t)) { meta.venue = t; break; }
    }

    if (!meta.date && fallbackDate) meta.date = parseDate(fallbackDate);
    return meta;
  }

  function classifyPlayoffRound(roundText) {
    var lower = roundText.toLowerCase();
    if (/final/i.test(lower) && !/semi|quarter/i.test(lower)) return "Finals";
    if (/semi/i.test(lower)) return "Top 4";
    if (/quarter/i.test(lower)) return "Top 8";
    if (/top\s*4/i.test(lower)) return "Top 4";
    if (/top\s*8/i.test(lower)) return "Top 8";
    return "Playoff";
  }

  function parseMatchTable(detailsEl) {
    var matches = [];
    var tables = detailsEl.querySelectorAll("table");

    for (var ti = 0; ti < tables.length; ti++) {
      var table = tables[ti];
      var ths = Array.from(table.querySelectorAll("th"));
      var headers = ths.map(function(th) { return th.textContent.trim().toLowerCase(); });

      if (headers.some(function(h) { return h.includes("total wins") || h.includes("xp gained") || h.includes("net rating"); })) continue;

      var roundIdx = headers.findIndex(function(h) { return h.includes("round") || h.includes("playoff") || h === "rnd" || h === "#"; });
      var oppIdx = headers.findIndex(function(h) { return h.includes("opponent") || h.includes("player") || h.includes("team") || h === "name"; });
      var resultIdx = headers.findIndex(function(h) { return h.includes("result") || h.includes("outcome") || h === "w/l" || h === "win/loss"; });

      if (oppIdx === -1 || resultIdx === -1) continue;

      var isPlayoff = headers.some(function(h) { return h.includes("playoff") || h.includes("top"); });
      var tbodyRows = table.querySelectorAll("tbody tr");
      var rows = tbodyRows.length > 0 ? tbodyRows : Array.from(table.querySelectorAll("tr")).slice(1);

      for (var ri = 0; ri < rows.length; ri++) {
        var cells = Array.from(rows[ri].querySelectorAll("td"));
        if (cells.length <= Math.max(oppIdx, resultIdx)) continue;

        var roundText = roundIdx >= 0 ? (cells[roundIdx].textContent || "").trim() : "0";
        var oppRaw = (cells[oppIdx].textContent || "").trim();
        var resultText = (cells[resultIdx].textContent || "").trim().toLowerCase();

        if (/^bye$/i.test(oppRaw) || /bye/i.test(resultText)) {
          matches.push({ round: parseInt(roundText) || 0, roundLabel: isPlayoff ? classifyPlayoffRound(roundText) : "", opponent: "BYE", opponentGemId: "", result: "bye" });
          continue;
        }
        if (!oppRaw || oppRaw.length < 2) continue;

        var result;
        if (resultText === "win" || resultText === "w") result = "win";
        else if (resultText === "loss" || resultText === "l") result = "loss";
        else if (resultText === "draw" || resultText === "d") result = "draw";
        else continue;

        var gemIdMatch = oppRaw.match(/\((\d+)\)\s*$/);
        matches.push({
          round: parseInt(roundText) || 0,
          roundLabel: isPlayoff ? classifyPlayoffRound(roundText) : "",
          opponent: oppRaw.replace(/\s*\(\d+\)\s*$/, "").trim(),
          opponentGemId: gemIdMatch ? gemIdMatch[1] : "",
          result: result,
        });
      }
    }
    return matches;
  }

  // Texts under the "Decklists" heading of an event's details
  function decklistTexts(detailsEl) {
    var texts = [];
    var heading = Array.from(detailsEl.querySelectorAll("h5")).find(function(h) { return h.textContent.trim() === "Decklists"; });
    for (var el = heading && heading.nextElementSibling; el; el = el.nextElementSibling) {
      el.querySelectorAll("a, td, span, div, p").forEach(function(child) { texts.push(child.textContent.trim()); });
      if (el.children.length <= 1) texts.push(el.textContent.trim());
    }
    return texts;
  }

  // Decklist links on an event card (player page)
  function eventCardTexts(eventEl) {
    return Array.from(eventEl.querySelectorAll(".event__decklists a")).map(function(a) { return a.textContent.trim(); });
  }

  // Up to 12 short texts to send when none of them is a known hero: the site can
  // recognise a hero this list doesn't have yet.
  function findHero(texts) {
    var hero = texts.find(function(t) { return KNOWN_HEROES.has(t); });
    if (hero) return { hero: hero };
    var heroText = Array.from(new Set(texts)).filter(function(t) { return t.length >= 2 && t.length <= 60; }).slice(0, 12);
    return { hero: "Unknown", heroText: heroText.length > 0 ? heroText : undefined };
  }

  // ── Read GEM's Pages ──

  // GEM is slow now and then: three tries
  async function loadPage(path) {
    for (var attempt = 1; ; attempt++) {
      try {
        var resp = await fetch(path, { credentials: "same-origin" });
        if (!resp.ok) throw new Error("GEM answered with error " + resp.status);
        return new DOMParser().parseFromString(await resp.text(), "text/html");
      } catch (err) {
        if (attempt === 3) throw err;
        await new Promise(function (done) { setTimeout(done, attempt * 1000); });
      }
    }
  }

  async function parseEvents(doc) {
    var events = [];
    var eventEls = doc.querySelectorAll("div.event");

    for (var i = 0; i < eventEls.length; i++) {
      var eventEl = eventEls[i];
      var titleEl = eventEl.querySelector("h4.event__title") || eventEl.querySelector(".event__title");
      var whenEl = eventEl.querySelector(".event__when");
      var when = whenEl ? whenEl.textContent.trim() : "";

      var metaSpans = Array.from(eventEl.querySelectorAll(".event__meta-item > span, .event__meta-item span"));
      var metaTexts = metaSpans.map(function(s) { return s.textContent.trim(); }).filter(function(t) { return t.length > 0; });
      var meta = classifyMetaItems(metaTexts, when);

      // A finished event has its rounds and decklists on the page
      var details = eventEl.querySelector("details.event__extra-details");
      var matches = parseMatchTable(details || eventEl);
      var heroTexts = details ? decklistTexts(details) : eventCardTexts(eventEl);

      // One that's still running has them on its report page
      var report = !details && matches.length === 0 && eventEl.querySelector("a[href*='/profile/report/']");
      if (report && whenEl && (/in\s*progress/i.test(when) || whenEl.classList.contains("event__when--active"))) {
        try {
          var reportDoc = await loadPage(report.getAttribute("href"));
          matches = parseMatchTable(reportDoc.body);
          heroTexts = heroTexts.concat(decklistTexts(reportDoc.body));
        } catch (err) { /* the finished events can go on without it */ }
      }
      if (matches.length === 0) continue;

      var played = findHero(heroTexts);
      events.push({
        gemEventId: eventEl.id || "", name: titleEl ? titleEl.textContent.trim() : "",
        date: meta.date, // Empty while an event is running: the site takes today and corrects it later
        venue: meta.venue, eventType: meta.eventType, format: meta.format, rated: meta.rated,
        xpModifier: meta.xpModifier, hero: played.hero, heroText: played.heroText, matches: matches,
      });
    }
    return events;
  }

  var pages = {};         // Number of a history page → its events
  var pageCount = 1;
  var playerEvents = [];  // From the player page, which also lists events that are still running
  var userGemId = "";
  var stopped = false;    // Closed by the player, or on the way to FaB Stats

  async function readHistoryPage(number) {
    // Page 1 too: the one on the screen can be shorter than what GEM sends
    var doc = await loadPage("/profile/history/?page=" + number);
    // A page without events: GEM asks to sign in again
    if (number > 1 && !doc.querySelector("div.event")) throw new Error("Page " + number + " is empty");
    doc.querySelectorAll("a[href*='page=']").forEach(function (link) {
      var m = link.getAttribute("href").match(/[?&]page=(\d+)/);
      if (m) pageCount = Math.max(pageCount, parseInt(m[1]));
    });
    pages[number] = await parseEvents(doc);
  }

  async function readPlayerPage() {
    var doc = await loadPage("/profile/player/");
    var id = doc.body.textContent.match(/GEM\s*ID[:\s]*(\d+)/i);
    if (id) userGemId = id[1];
    playerEvents = await parseEvents(doc);
  }

  function missingPages() {
    var numbers = [];
    for (var n = 1; n <= pageCount; n++) if (!pages[n]) numbers.push(n);
    return numbers;
  }

  function eventsSoFar() {
    var history = [];
    for (var n = 1; n <= pageCount; n++) history = history.concat(pages[n] || []);
    // On the player page and in the history, or on two pages because GEM got a new event meanwhile
    var seen = new Set();
    function isNew(e) {
      if (!e.gemEventId) return true;
      return !seen.has(e.gemEventId) && !!seen.add(e.gemEventId);
    }
    history = history.filter(isNew);
    return playerEvents.filter(isNew).concat(history);
  }

  function countMatches(events) {
    return events.reduce(function (sum, e) { return sum + e.matches.length; }, 0);
  }

  function matchesText(count) {
    return count + (count === 1 ? " match" : " matches");
  }

  // ── Window ──
  // Every style is set on its element: GEM's security settings could refuse HTML text
  // with styles in it.

  var ui = null;

  function add(parent, tag, css, text) {
    var node = document.createElement(tag);
    node.style.cssText = css;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function closeWindow() {
    stopped = true;
    if (ui) ui.back.remove();
    ui = null;
  }

  function openWindow() {
    var font = "font-family:system-ui,-apple-system,sans-serif;";
    var button = "display:none;box-sizing:border-box;width:100%;min-height:48px;margin:12px 0 0;padding:12px 20px;border-radius:12px;cursor:pointer;font-size:15px;font-weight:700;line-height:1.3;" + font;
    var back = add(document.body, "div", "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);" + font);
    back.id = "fab-stats-sync";
    var panel = add(back, "div", "position:relative;box-sizing:border-box;width:90%;max-width:400px;padding:32px 24px 24px;background:#1a1a2e;border:2px solid #60a5fa;border-radius:16px;text-align:center;line-height:1.5;box-shadow:0 16px 48px rgba(0,0,0,0.6);");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "FaB Stats Sync");
    var close = add(panel, "button", "position:absolute;top:4px;right:4px;width:44px;height:44px;padding:0;background:none;border:none;color:#aaa;font-size:24px;line-height:1;cursor:pointer;" + font, "\u00d7");
    close.setAttribute("aria-label", "Close");
    close.onclick = closeWindow;

    var title = add(panel, "div", "margin:0 24px 8px;font-size:18px;font-weight:700;color:#e8e0cc;");
    var text = add(panel, "div", "font-size:14px;color:#aaa;");
    text.setAttribute("aria-live", "polite");
    var count = add(panel, "div", "margin-top:16px;font-size:28px;font-weight:800;line-height:1.2;color:#60a5fa;");
    var bar = add(panel, "div", "height:6px;margin-top:16px;overflow:hidden;background:#333;border-radius:3px;");
    var fill = add(bar, "div", "width:0;height:100%;background:#60a5fa;border-radius:3px;transition:width 0.3s;");
    var hint = add(panel, "div", "margin-top:16px;font-size:13px;color:#aaa;");
    var main = add(panel, "button", button + "background:#2563eb;border:2px solid #60a5fa;color:#fff;");
    var other = add(panel, "button", button + "background:none;border:1px solid #60a5fa;color:#60a5fa;");
    return { back: back, title: title, text: text, count: count, bar: bar, fill: fill, hint: hint, main: main, other: other };
  }

  // view: title, text, count (matches), done (0 to 1, for the bar), hint, main and other
  // (buttons: label and onClick)
  function show(view) {
    if (!ui) ui = openWindow();
    ui.title.textContent = view.title;
    ui.text.textContent = view.text || "";
    ui.count.textContent = view.count ? matchesText(view.count) : "";
    ui.bar.style.display = view.done === undefined ? "none" : "block";
    ui.fill.style.width = Math.round(100 * (view.done || 0)) + "%";
    ui.hint.textContent = view.hint || "";
    [[ui.main, view.main], [ui.other, view.other]].forEach(function (pair) {
      pair[0].style.display = pair[1] ? "block" : "none";
      if (!pair[1]) return;
      pair[0].textContent = pair[1].label;
      pair[0].onclick = pair[1].onClick;
    });
  }

  function showProgress() {
    var read = pageCount - missingPages().length;
    var count = countMatches(eventsSoFar());
    show({
      title: "Reading your GEM history",
      text: read === 0 ? "This takes a few seconds..." : "Page " + read + " of " + pageCount,
      count: count,
      done: read / pageCount,
      hint: count > 0 ? "Your newest events come first. If that's all you need:" : "",
      main: count > 0 && { label: "Import " + matchesText(count) + " now", onClick: handOver },
    });
  }

  function showError(err) {
    show({ title: "That didn't work", text: (err && err.message) || String(err), main: { label: "Close", onClick: closeWindow } });
  }

  // ── Hand Over to FaB Stats ──

  // The matches travel in the address, packed where the browser can do that
  async function pack(json) {
    var content = new Blob([json]);
    if (window.CompressionStream) content = new Response(content.stream().pipeThrough(new CompressionStream("gzip")));
    var bytes = new Uint8Array(await content.arrayBuffer());
    var text = "";
    for (var i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(text);
  }

  async function handOver() {
    try {
      stopped = true;
      var events = eventsSoFar();
      show({ title: "Opening FaB Stats", text: "You can check everything there before it's saved.", count: countMatches(events) });

      var allMatches = [];
      events.forEach(function (evt) {
        evt.matches.forEach(function (m) {
          allMatches.push({
            event: evt.name, date: evt.date, venue: evt.venue,
            eventType: evt.eventType, eventTier: getEventTier(evt.eventType),
            format: evt.format, rated: evt.rated, hero: evt.hero, heroText: evt.heroText,
            round: m.round, roundLabel: m.roundLabel,
            opponent: m.opponent, opponentGemId: m.opponentGemId,
            result: m.result, gemEventId: evt.gemEventId,
            xpModifier: evt.xpModifier, extensionVersion: "bookmarklet-2.0",
          });
        });
      });

      var packed = await pack(JSON.stringify({ fabStatsVersion: 2, userGemId: userGemId, matches: allMatches }));
      if (packed.length > 1000000) {
        throw new Error("That's more than this browser can hand over at once. Tap the bookmark again and don't wait for the last page: your newest matches come first.");
      }
      // A click on a link: more reliable on iPhones than setting the address
      var link = add(ui.back, "a", "display:none;");
      link.href = "https://www.fabstats.net/import#quickext=" + packed;
      link.click();
    } catch (err) {
      showError(err);
    }
  }

  // ── Start ──

  async function readPages() {
    var tried = new Set();
    while (!stopped) {
      // Newest first, three at a time. The first page tells how many there are.
      var next = missingPages().filter(function (n) { return !tried.has(n); }).slice(0, 3);
      if (next.length === 0) return;
      next.forEach(function (n) { tried.add(n); });
      await Promise.all(next.map(function (n) { return readHistoryPage(n).catch(function () {}); }));
      if (!stopped) showProgress();
    }
  }

  async function start() {
    try {
      stopped = false;
      showProgress();
      await Promise.all([readPages(), readPlayerPage().catch(function () {})]);
      if (stopped) return;

      var onlyThisPage = !pages[1];
      if (onlyThisPage) pages[1] = await parseEvents(document);
      var count = countMatches(eventsSoFar());
      var missing = missingPages();

      if (count === 0) {
        show({
          title: "No matches found",
          text: "Please check that you're signed in to GEM and that your history lists events with results. Then tap the bookmark again.",
          main: { label: "Open my GEM history", onClick: function () { location.href = HISTORY; } },
        });
      } else if (onlyThisPage) {
        show({
          title: "Only this page worked",
          text: "GEM didn't send the rest of your history. You can import what's on this page.",
          count: count,
          main: { label: "Import " + matchesText(count), onClick: handOver },
        });
      } else if (missing.length > 0) {
        show({
          title: "Almost everything",
          text: (missing.length === 1 ? "Page " + missing[0] : missing.length + " pages") + " of your history didn't load. You can also import the rest now and tap the bookmark again later.",
          count: count,
          main: { label: "Try again", onClick: start },
          other: { label: "Import " + matchesText(count), onClick: handOver },
        });
      } else {
        await handOver();
      }
    } catch (err) {
      showError(err);
    }
  }

  // Coming back to GEM with the back button, the window should be gone
  window.addEventListener("pagehide", closeWindow, { once: true });
  start();
})();
