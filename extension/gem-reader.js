/**
 * Reads a player's match history out of GEM's pages.
 *
 * Two places use this one file: the extension's buttons on GEM (content.js), and fabstats.net
 * itself (src/lib/gem-reader.ts), which gets the pages through background.js. They fetch a page
 * in different ways, so both hand in their own getPage(address), which returns a document.
 *
 * The bookmark (public/bookmarklet.js) and the server (netlify/functions/lib/gem-scraper.ts)
 * have readers of their own. When GEM changes a page, all three need the change.
 */
(function () {
  "use strict";

  const GEM = "https://gem.fabtcg.com";

  // ── Known FaB Hero Names ──────────────────────────────────────
  const KNOWN_HEROES = new Set([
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

  // ── Known Formats ─────────────────────────────────────────────
  const KNOWN_FORMATS = [
    "Classic Constructed",
    "Silver Age",
    "Blitz",
    "Draft",
    "Sealed",
    "Clash",
    "Ultimate Pit Fight",
    "Living Legend",
    "Golden Age",
    "Commoner",
  ];

  // Aliases for format meta items that don't exactly match
  const FORMAT_ALIASES = {
    "booster draft": "Draft",
    "sealed deck": "Sealed",
    "living legend": "Living Legend",
  };

  // ── Date Parsing ──────────────────────────────────────────────

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  // "Dec. 27, 2026, 6:30 PM", "December 27, 2026"
  const DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i;

  /** "YYYY-MM-DD", or "" for anything that GEM doesn't write today. Date() would guess, and take
   *  the 6th of December for the 12th of June if it came as 6/12/2026. */
  function parseDate(text) {
    const [, month, day, year] = DAY.exec(text || "") || [];
    if (!month) return "";
    const number = MONTHS.indexOf(month.toLowerCase()) + 1;
    return [year, String(number).padStart(2, "0"), day.padStart(2, "0")].join("-");
  }

  // ── Event Type Guessing from Meta Item ────────────────────────

  function guessEventType(text) {
    const lower = text.toLowerCase();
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

  // ── Event Tier Classification ───────────────────────────────

  function getEventTier(eventType) {
    switch (eventType) {
      case "Armory":
      case "Super Armory":
      case "On Demand":
      case "Pre-Release":
        return "casual";
      case "Skirmish":
      case "Road to Nationals":
      case "ProQuest":
      case "PTI":
        return "competitive";
      case "Battle Hardened":
      case "The Calling":
      case "Nationals":
      case "Pro Tour":
      case "Worlds":
        return "professional";
      default:
        return "";
    }
  }

  // ── Meta Item Classification ──────────────────────────────────

  function classifyMetaItems(items, fallbackDate) {
    const meta = {
      date: "",
      venue: "",
      eventType: "",
      format: "",
      rated: false,
      xpModifier: 0,
    };

    const unmatched = [];

    for (const text of items) {
      const date = parseDate(text);
      if (date) {
        if (!meta.date) meta.date = date;
        continue;
      }

      // Format: exact match, alias, or contains match
      const trimmed = text.trim();
      const trimmedLower = trimmed.toLowerCase();
      if (KNOWN_FORMATS.some(f => f.toLowerCase() === trimmedLower)) {
        meta.format = KNOWN_FORMATS.find(f => f.toLowerCase() === trimmedLower);
        continue;
      }
      if (FORMAT_ALIASES[trimmedLower]) {
        meta.format = FORMAT_ALIASES[trimmedLower];
        continue;
      }

      // Rated / Not Rated
      if (/^\s*Rated\s*$/i.test(text)) { meta.rated = true; continue; }
      if (/^\s*Not Rated\s*$/i.test(text) || /^\s*Unrated\s*$/i.test(text)) { meta.rated = false; continue; }

      // XP Modifier
      const xpMatch = text.match(/XP Modifier:\s*(\d+)/i);
      if (xpMatch) { meta.xpModifier = parseInt(xpMatch[1]); continue; }

      // Event type: contains known event type keywords
      const eventType = guessEventType(text);
      if (eventType) {
        meta.eventType = eventType;
        continue;
      }

      // Unmatched — candidate for venue
      unmatched.push(text);
    }

    // Venue: first unmatched item that looks like a venue (not a number, not too short)
    for (const text of unmatched) {
      const t = text.trim();
      if (t.length >= 2 && t.length < 150 && !/^\d+$/.test(t)) {
        meta.venue = t;
        break;
      }
    }

    // Fallback date from event__when element
    if (!meta.date && fallbackDate) {
      meta.date = parseDate(fallbackDate);
    }

    return meta;
  }

  // ── Playoff Round Classification ──────────────────────────────

  function classifyPlayoffRound(roundText) {
    const lower = roundText.toLowerCase();
    if (/final/i.test(lower) && !/semi|quarter/i.test(lower)) return "Finals";
    if (/semi/i.test(lower)) return "Top 4";
    if (/quarter/i.test(lower)) return "Top 8";
    if (/top\s*4/i.test(lower)) return "Top 4";
    if (/top\s*8/i.test(lower)) return "Top 8";
    return "Playoff";
  }

  // ── Match Table Parsing ───────────────────────────────────────

  function parseMatchTable(detailsEl) {
    const matches = [];
    const tables = detailsEl.querySelectorAll("table");

    for (const table of tables) {
      const ths = [...table.querySelectorAll("th")];
      const headers = ths.map(th => th.textContent.trim().toLowerCase());

      // Skip summary tables (Total Wins, XP Gained, Net Rating Change)
      if (headers.some(h =>
        h.includes("total wins") ||
        h.includes("xp gained") ||
        h.includes("net rating")
      )) continue;

      // Identify match tables by required columns
      const roundIdx = headers.findIndex(h =>
        h.includes("round") || h.includes("playoff") || h === "rnd" || h === "#"
      );
      const oppIdx = headers.findIndex(h =>
        h.includes("opponent") || h.includes("player") || h.includes("team") || h === "name"
      );
      const resultIdx = headers.findIndex(h =>
        h.includes("result") || h.includes("outcome") || h === "w/l" || h === "win/loss"
      );

      // Need at least opponent + result columns
      if (oppIdx === -1 || resultIdx === -1) continue;

      const isPlayoff = headers.some(h => h.includes("playoff") || h.includes("top"));

      // Parse rows — try tbody first, then all tr (skip header)
      const tbodyRows = table.querySelectorAll("tbody tr");
      const rows = tbodyRows.length > 0
        ? tbodyRows
        : [...table.querySelectorAll("tr")].slice(1);

      for (const row of rows) {
        const cells = [...row.querySelectorAll("td")];
        if (cells.length <= Math.max(oppIdx, resultIdx)) continue;

        const roundText = roundIdx >= 0 ? (cells[roundIdx]?.textContent || "").trim() : "0";
        const oppRaw = (cells[oppIdx]?.textContent || "").trim();
        const resultText = (cells[resultIdx]?.textContent || "").trim().toLowerCase();

        // Handle byes
        if (/^bye$/i.test(oppRaw) || /bye/i.test(resultText)) {
          matches.push({
            round: parseInt(roundText) || 0,
            roundLabel: isPlayoff ? classifyPlayoffRound(roundText) : "",
            opponent: "BYE",
            opponentGemId: "",
            result: "bye",
          });
          continue;
        }

        if (!oppRaw || oppRaw.length < 2) continue;

        let result;
        if (resultText === "win" || resultText === "w") result = "win";
        else if (resultText === "loss" || resultText === "l") result = "loss";
        else if (resultText === "draw" || resultText === "d") result = "draw";
        else continue;

        const gemIdMatch = oppRaw.match(/\((\d+)\)\s*$/);
        matches.push({
          round: parseInt(roundText) || 0,
          roundLabel: isPlayoff ? classifyPlayoffRound(roundText) : "",
          opponent: oppRaw.replace(/\s*\(\d+\)\s*$/, "").trim(),
          opponentGemId: gemIdMatch ? gemIdMatch[1] : "",
          result,
        });
      }
    }

    return matches;
  }

  // ── Hero Extraction from the Decklists ────────────────────────

  // Texts under the "Decklists" heading of an event's details
  function decklistTexts(detailsEl) {
    const texts = [];
    const heading = [...detailsEl.querySelectorAll("h5")].find((h) => h.textContent.trim() === "Decklists");
    for (let el = heading && heading.nextElementSibling; el; el = el.nextElementSibling) {
      // Links, cells, spans, divs
      for (const child of el.querySelectorAll("a, td, span, div, p")) texts.push(child.textContent.trim());
      // The element's own text if it's a leaf
      if (el.children.length <= 1) texts.push(el.textContent.trim());
    }
    return texts;
  }

  // Decklist links on an event card (player page)
  function eventCardTexts(eventEl) {
    return [...eventEl.querySelectorAll(".event__decklists a")].map((a) => a.textContent.trim());
  }

  // The hero played, or "Unknown" plus the texts themselves: the site always has
  // the current hero list, so it can recognise a hero newer than this extension.
  function findHero(texts) {
    const hero = texts.find((t) => KNOWN_HEROES.has(t));
    if (hero) return { hero };
    const heroText = [...new Set(texts)].filter((t) => t.length >= 2 && t.length <= 60).slice(0, 12);
    return heroText.length > 0 ? { hero: "Unknown", heroText } : { hero: "Unknown" };
  }

  // ── One Event ─────────────────────────────────────────────────

  const documentText = (doc) => (doc.body && (doc.body.innerText || doc.body.textContent)) || "";

  async function parseOneEvent(eventEl, getPage) {
    const titleEl = eventEl.querySelector("h4.event__title") || eventEl.querySelector(".event__title");
    const whenEl = eventEl.querySelector(".event__when");
    const whenText = whenEl ? whenEl.textContent : "";

    // Parse structured meta items
    const metaSpans = [...eventEl.querySelectorAll(".event__meta-item > span, .event__meta-item span")];
    const metaTexts = metaSpans.map((s) => s.textContent.trim()).filter((t) => t.length > 0);
    const meta = classifyMetaItems(metaTexts, whenText.trim());
    const event = {
      gemEventId: eventEl.id || "",
      name: titleEl ? titleEl.textContent.trim() : "",
      // Empty while the event is running, as GEM doesn't show the day yet. The site then
      // takes today and knows that it's a guess.
      date: meta.date,
      venue: meta.venue,
      eventType: meta.eventType,
      format: meta.format,
      rated: meta.rated,
      xpModifier: meta.xpModifier,
    };

    // Over: the rounds are in the event's details
    const details = eventEl.querySelector("details.event__extra-details");
    if (details) {
      const matches = parseMatchTable(details);
      return matches.length > 0 ? { ...event, ...findHero(decklistTexts(details)), matches } : null;
    }

    // Still running: the rounds so far are on the report page
    const isInProgress =
      whenEl && (whenEl.classList.contains("event__when--active") || /in\s*progress/i.test(whenText));
    const reportLink = isInProgress && eventEl.querySelector('a[href*="/profile/report/"]');
    if (!reportLink) return null;
    const report = new URL(reportLink.getAttribute("href"), GEM);
    const reportDoc = await getPage(report.pathname + report.search).catch(() => null);
    if (!reportDoc) return null;
    const matches = parseMatchTable(reportDoc.body);
    // Event card decklists first, then the report page
    const texts = [...eventCardTexts(eventEl), ...decklistTexts(reportDoc.body)];
    return matches.length > 0 ? { ...event, ...findHero(texts), running: true, matches } : null;
  }

  async function parseEvents(doc, getPage) {
    const events = [];
    for (const eventEl of doc.querySelectorAll("div.event")) {
      const parsed = await parseOneEvent(eventEl, getPage);
      if (parsed) events.push(parsed);
    }
    return events;
  }

  // ── The Whole History ─────────────────────────────────────────

  function countPages(doc) {
    let max = 1;
    for (const link of doc.querySelectorAll("a[href*='page=']")) {
      const m = (link.getAttribute("href") || "").match(/[?&]page=(\d+)/);
      if (m) max = Math.max(max, parseInt(m[1]));
    }
    return max;
  }

  /**
   * The events of the history, newest first, and after them the ones that are still running.
   *
   * Options:
   *   maxPages, maxEvents  no more than so many
   *   sinceDate            nothing before this day ("YYYY-MM-DD")
   *   isKnown(event, all)  stops at a page with nothing but known events: the rest is older.
   *                        `all`: every event so far, with the ones on the player page
   *   isPlayer(gemId)      false stops right away, without events: it's somebody else's history
   *   onProgress(page, pages, events)
   *
   * Returns { events, gemId, missedPages }: the player's own GEM number ("" if GEM doesn't
   * say), and how many pages couldn't be read. Fails if not even the first one could.
   */
  async function readHistory(getPage, options) {
    const { maxPages, maxEvents, sinceDate, isKnown, isPlayer, onProgress } = options || {};
    const getHistory = (page) => getPage("/profile/history/?page=" + page);

    // Always page 1 from the server, never the page on screen: GEM's live view can be a
    // shortened one with only the last few events, while a fresh page has about ten.
    const playerPage = getPage("/profile/player/").catch(() => null);
    const doc1 = await getHistory(1);
    const player = await playerPage;
    const number = player && documentText(player).match(/GEM\s*ID[:\s]*(\d+)/i);
    const gemId = number ? number[1] : "";
    if (isPlayer && !isPlayer(gemId)) return { events: [], gemId, missedPages: player ? 0 : 1 };
    const pages = maxPages ? Math.min(countPages(doc1), maxPages) : countPages(doc1);
    // The player page has the events that are still running, and recent ones
    const current = player ? await parseEvents(player, getPage) : [];

    let events = [];
    let missedPages = 0;
    let done = false;
    const unlisted = (found) => {
      const listed = new Set(events.map((e) => e.gemEventId).filter(Boolean));
      return found.filter((e) => !listed.has(e.gemEventId));
    };
    const add = async (doc) => {
      // An event that a store reports while we read moves the others down: then the last one of a
      // page is the first one of the next page, too
      const found = unlisted(await parseEvents(doc, getPage));
      events = events.concat(found);
      const all = events.concat(current);
      done =
        done ||
        (!!maxEvents && events.length >= maxEvents) ||
        (!!sinceDate && found.some((e) => e.date && e.date < sinceDate)) ||
        (!!isKnown && found.length > 0 && (await Promise.all(found.map((e) => isKnown(e, all)))).every(Boolean));
    };

    await add(doc1);
    if (onProgress) onProgress(1, pages, events.length);

    // The rest three at a time
    for (let batch = 2; batch <= pages && !done; batch += 3) {
      const numbers = [batch, batch + 1, batch + 2].filter((p) => p <= pages);
      const docs = await Promise.all(
        numbers.map((p) => getHistory(p).catch(() => getHistory(p).catch(() => null))),
      );
      for (const doc of docs) {
        if (doc) await add(doc);
        else missedPages++;
      }
      if (onProgress) onProgress(numbers[numbers.length - 1], pages, events.length);
    }
    if (maxEvents) events = events.slice(0, maxEvents);

    events = events.concat(unlisted(current));
    // An event whose date couldn't be read stays: rather one too many, the import skips copies
    if (sinceDate) events = events.filter((e) => !e.date || e.date >= sinceDate);

    return { events, gemId, missedPages };
  }

  // ── What FaB Stats Gets ───────────────────────────────────────

  /** One entry per match, as parseExtensionJson() (src/lib/gem-paste-import.ts) reads them. */
  function toPayload(events, gemId, extensionVersion) {
    const matches = events.flatMap((event) =>
      event.matches.map((match) => ({
        event: event.name,
        date: event.date,
        venue: event.venue,
        eventType: event.eventType,
        eventTier: getEventTier(event.eventType),
        format: event.format,
        rated: event.rated,
        hero: event.hero,
        heroText: event.heroText,
        round: match.round,
        roundLabel: match.roundLabel,
        opponent: match.opponent,
        opponentGemId: match.opponentGemId,
        result: match.result,
        gemEventId: event.gemEventId,
        xpModifier: event.xpModifier,
        extensionVersion,
      })),
    );
    return { fabStatsVersion: 2, userGemId: gemId || "", matches };
  }

  globalThis.FabStatsGem = { readHistory, toPayload, parseDate };
})();
