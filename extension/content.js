(function () {
  "use strict";

  // Only run on history and profile pages
  if (!location.pathname.startsWith("/profile/history") &&
      !location.pathname.startsWith("/profile/player")) return;

  // Here from FaB Stats only to sign in: all they need is the way back (signed-in.js)
  if (new URLSearchParams(location.search).get("from") === "fabstats") return;

  // Prevent double injection
  if (document.getElementById("fab-stats-exporter")) return;

  const VERSION = "2.6.0";
  const FABSTATS_IMPORT_URL = "https://www.fabstats.net/import";

  // ── Pages of GEM, for the reader (gem-reader.js) ──────────────

  async function getPage(address) {
    if (address === "/profile/player/" && location.pathname.startsWith("/profile/player")) return document;
    const resp = await fetch(address, { credentials: "same-origin" });
    if (!resp.ok) throw new Error(address + ": HTTP " + resp.status);
    return new DOMParser().parseFromString(await resp.text(), "text/html");
  }

  // ── Deliver to FaB Stats ──────────────────────────────────────

  async function deliverToFabStats(payload, quickMode) {
    if (payload.matches.length === 0) {
      showError("No matches found. Make sure you're on your GEM History page with events listed.");
      return;
    }

    const compact = JSON.stringify(payload);
    const hashPrefix = quickMode ? "#quickext=" : "#ext=";

    // Copy to clipboard
    let clipboardOk = false;
    try {
      await navigator.clipboard.writeText(compact);
      clipboardOk = true;
    } catch { /* clipboard might not be available */ }

    // Build import URL with data in hash
    let importUrl = FABSTATS_IMPORT_URL;
    try {
      const encoded = btoa(
        encodeURIComponent(compact).replace(/%([0-9A-F]{2})/g, function (_, p1) {
          return String.fromCharCode(parseInt(p1, 16));
        })
      );
      if (encoded.length < 1000000) {
        importUrl = FABSTATS_IMPORT_URL + hashPrefix + encoded;
      }
    } catch { /* encoding failed, use base URL */ }

    if (quickMode) {
      // Quick Sync — auto-redirect, no completion overlay
      window.open(importUrl, "_blank");
      hideOverlay();
      return;
    }

    const needsFileDownload = importUrl === FABSTATS_IMPORT_URL;
    showCompletionOverlay(
      payload.matches.length,
      importUrl,
      clipboardOk,
      needsFileDownload ? compact : null
    );
  }

  // ── Styles ────────────────────────────────────────────────────

  const styleEl = document.createElement("style");
  styleEl.textContent = `
    @keyframes fab-stats-pulse {
      0%, 100% { box-shadow: 0 4px 20px rgba(96,165,250,0.3), 0 2px 8px rgba(0,0,0,0.3); }
      50% { box-shadow: 0 4px 28px rgba(96,165,250,0.6), 0 2px 12px rgba(0,0,0,0.4); }
    }
    @keyframes fab-stats-spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    #fab-stats-exporter .fab-stats-export-btn { animation: fab-stats-pulse 2s ease-in-out infinite; }
    #fab-stats-exporter .fab-stats-export-btn:hover { animation: none; }
    #fab-stats-exporter .fab-stats-export-btn:disabled { animation: none; }
    #fab-stats-overlay { transition: opacity 0.3s ease; }
    #fab-stats-exporter input[type=number]::-webkit-inner-spin-button,
    #fab-stats-exporter input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    #fab-stats-exporter input[type=number] { -moz-appearance: textfield; }
  `;
  document.head.appendChild(styleEl);

  // ── Floating Buttons Container ───────────────────────────────

  const btnContainer = document.createElement("div");
  btnContainer.id = "fab-stats-exporter";
  Object.assign(btnContainer.style, {
    position: "fixed",
    bottom: "24px",
    right: "80px",
    zIndex: "99999",
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "6px",
    fontFamily: "system-ui, -apple-system, sans-serif",
    width: "220px",
  });

  // ── Quick Sync Button (primary — used most often) ──────────────

  const quickBtn = document.createElement("button");
  const QUICK_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px;margin-right:6px;"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>';
  quickBtn.innerHTML = QUICK_ICON + "Quick Sync";
  Object.assign(quickBtn.style, {
    width: "100%",
    boxSizing: "border-box",
    padding: "12px 20px",
    background: "linear-gradient(135deg, #60a5fa, #3b82f6, #2563eb)",
    color: "#ffffff",
    border: "2px solid #60a5fa",
    borderRadius: "10px",
    fontWeight: "800",
    fontSize: "14px",
    cursor: "pointer",
    boxShadow: "0 4px 20px rgba(96,165,250,0.3), 0 2px 8px rgba(0,0,0,0.3)",
    transition: "transform 0.15s, box-shadow 0.15s",
    fontFamily: "inherit",
    letterSpacing: "0.02em",
  });

  quickBtn.addEventListener("mouseenter", () => {
    quickBtn.style.transform = "translateY(-2px) scale(1.03)";
    quickBtn.style.boxShadow = "0 6px 24px rgba(96,165,250,0.6), 0 4px 12px rgba(0,0,0,0.4)";
  });
  quickBtn.addEventListener("mouseleave", () => {
    quickBtn.style.transform = "";
    quickBtn.style.boxShadow = "";
  });

  // ── Export All Button (secondary — full one-time history pull) ──

  const btn = document.createElement("button");
  btn.className = "fab-stats-export-btn";
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-1px;margin-right:5px;"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>Export All';
  Object.assign(btn.style, {
    width: "100%",
    boxSizing: "border-box",
    padding: "8px 16px",
    background: "rgba(30, 30, 50, 0.95)",
    color: "#60a5fa",
    border: "1px solid #60a5fa50",
    borderRadius: "8px",
    fontWeight: "700",
    fontSize: "12px",
    cursor: "pointer",
    transition: "all 0.15s",
    fontFamily: "inherit",
    letterSpacing: "0.02em",
  });

  btn.addEventListener("mouseenter", () => {
    btn.style.background = "rgba(96,165,250,0.15)";
    btn.style.borderColor = "#60a5fa";
  });
  btn.addEventListener("mouseleave", () => {
    btn.style.background = "rgba(30, 30, 50, 0.95)";
    btn.style.borderColor = "#60a5fa50";
  });

  // ── Quick Sync Selector ─────────────────────────────────────

  // Quick Sync range: "latest" (newest history page), "since" (events on/after a
  // date), or "pages" (manual N-page pull).
  const stored = JSON.parse(localStorage.getItem("fab-stats-quick-opts") || "null");
  let syncMode = (stored && stored.mode) || "latest";
  let syncCount = (stored && stored.count) || 1;
  let syncSince = (stored && stored.since) || "";
  // Migrate retired modes (smart / quick / events) to Latest.
  if (syncMode === "smart" || syncMode === "quick" || syncMode === "events") { syncMode = "latest"; }

  function saveSyncOpts() {
    localStorage.setItem("fab-stats-quick-opts", JSON.stringify({ mode: syncMode, count: syncCount, since: syncSince }));
  }

  // Resolve fetch options for the configured range: latest = newest page only,
  // since = everything on/after a date, pages = N history pages.
  function getSyncOpts() {
    if (syncMode === "pages") return { maxPages: syncCount };
    if (syncMode === "since") return syncSince ? { sinceDate: syncSince } : { maxPages: 1 };
    return { maxPages: 1 }; // "latest"
  }

  // "2026-07-01" → "Jul 1" for a compact button label (the date input below shows
  // the full date). Parsed by parts to avoid any timezone shift.
  function fmtSince(iso) {
    const p = (iso || "").split("-");
    if (p.length !== 3) return iso;
    const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+p[1] - 1];
    return mo ? mo + " " + (+p[2]) : iso;
  }
  function quickBtnLabel() {
    if (syncMode === "pages") return "Sync " + syncCount + " Page" + (syncCount === 1 ? "" : "s");
    if (syncMode === "since") return syncSince ? "Sync Since " + fmtSince(syncSince) : "Quick Sync";
    return "Quick Sync";
  }
  function updateQuickLabel() {
    quickBtn.innerHTML = QUICK_ICON + quickBtnLabel();
  }

  const selectorWrap = document.createElement("div");
  Object.assign(selectorWrap.style, {
    background: "rgba(20, 20, 40, 0.95)",
    borderRadius: "8px",
    border: "1px solid #333",
    padding: "6px",
  });

  function renderSelector() {
    selectorWrap.innerHTML = "";

    // Caption tying the range options to the Quick Sync button above (and making
    // it clear they do NOT affect Export All below).
    const caption = document.createElement("div");
    caption.textContent = "Quick Sync range";
    Object.assign(caption.style, {
      fontSize: "10px",
      color: "#8a8aa0",
      fontWeight: "700",
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      textAlign: "center",
      marginBottom: "5px",
    });
    selectorWrap.appendChild(caption);

    const row = document.createElement("div");
    Object.assign(row.style, {
      display: "flex",
      gap: "4px",
      alignItems: "center",
    });

    // ─ Latest button (newest history page) ─
    const latestToggle = document.createElement("button");
    latestToggle.textContent = "Latest";
    latestToggle.title = "Sync your most recent GEM history page (~10 events)";
    const isLatest = syncMode === "latest";
    Object.assign(latestToggle.style, {
      flex: "1",
      padding: "5px 0",
      background: isLatest ? "rgba(96,165,250,0.2)" : "transparent",
      color: isLatest ? "#60a5fa" : "#666",
      border: isLatest ? "1px solid #60a5fa" : "1px solid #444",
      borderRadius: "6px",
      fontSize: "11px",
      fontWeight: "700",
      cursor: "pointer",
      fontFamily: "inherit",
      transition: "all 0.15s",
    });
    latestToggle.addEventListener("click", () => {
      syncMode = "latest";
      saveSyncOpts();
      renderSelector();
    });

    // ─ Pages button + input ─
    const pagesWrap = document.createElement("div");
    const isPages = syncMode === "pages";
    Object.assign(pagesWrap.style, {
      flex: "1",
      display: "flex",
      gap: "3px",
      alignItems: "center",
      justifyContent: "center",
      padding: "3px 6px",
      background: isPages ? "rgba(96,165,250,0.2)" : "transparent",
      border: isPages ? "1px solid #60a5fa" : "1px solid #444",
      borderRadius: "6px",
      cursor: "pointer",
      transition: "all 0.15s",
    });

    const pagesLabel = document.createElement("span");
    pagesLabel.textContent = "Pages";
    Object.assign(pagesLabel.style, {
      color: isPages ? "#60a5fa" : "#666",
      fontSize: "11px",
      fontWeight: "700",
      fontFamily: "inherit",
      whiteSpace: "nowrap",
    });

    const pagesInput = document.createElement("input");
    pagesInput.type = "number";
    pagesInput.min = "1";
    pagesInput.max = "999";
    pagesInput.value = isPages ? String(syncCount) : "1";
    Object.assign(pagesInput.style, {
      width: "32px",
      padding: "2px 3px",
      background: isPages ? "rgba(0,0,0,0.3)" : "rgba(0,0,0,0.2)",
      color: isPages ? "#60a5fa" : "#888",
      border: "1px solid " + (isPages ? "rgba(96,165,250,0.5)" : "#333"),
      borderRadius: "4px",
      fontSize: "11px",
      fontWeight: "600",
      fontFamily: "inherit",
      textAlign: "center",
      outline: "none",
    });

    pagesInput.addEventListener("focus", () => {
      if (syncMode !== "pages") {
        syncMode = "pages";
        saveSyncOpts();
        renderSelector();
        setTimeout(() => {
          const inp = selectorWrap.querySelector('input[type="number"]');
          if (inp) inp.focus();
        }, 0);
      }
    });

    pagesInput.addEventListener("input", () => {
      const v = parseInt(pagesInput.value);
      if (v > 0) {
        syncMode = "pages";
        syncCount = v;
        saveSyncOpts();
        updateQuickLabel();
      }
    });

    pagesWrap.addEventListener("click", (e) => {
      if (e.target === pagesInput) return;
      if (syncMode !== "pages") {
        syncMode = "pages";
        saveSyncOpts();
        renderSelector();
      }
      // Focus the (possibly rebuilt) input so the user can type immediately.
      const inp = selectorWrap.querySelector('input[type="number"]');
      if (inp) inp.focus();
    });

    pagesWrap.appendChild(pagesLabel);
    pagesWrap.appendChild(pagesInput);

    row.appendChild(latestToggle);
    row.appendChild(pagesWrap);
    selectorWrap.appendChild(row);

    // ─ "Since date" row ─
    const isSince = syncMode === "since";
    const sinceWrap = document.createElement("div");
    Object.assign(sinceWrap.style, {
      display: "flex",
      gap: "5px",
      alignItems: "center",
      marginTop: "5px",
      padding: "4px 6px",
      background: isSince ? "rgba(96,165,250,0.2)" : "transparent",
      border: isSince ? "1px solid #60a5fa" : "1px solid #444",
      borderRadius: "6px",
      cursor: "pointer",
      transition: "all 0.15s",
    });
    const sinceLabel = document.createElement("span");
    sinceLabel.textContent = "Since";
    Object.assign(sinceLabel.style, {
      color: isSince ? "#60a5fa" : "#666",
      fontSize: "11px",
      fontWeight: "700",
      fontFamily: "inherit",
      whiteSpace: "nowrap",
    });
    const sinceInput = document.createElement("input");
    sinceInput.type = "date";
    if (syncSince) sinceInput.value = syncSince;
    Object.assign(sinceInput.style, {
      flex: "1",
      padding: "2px 4px",
      background: isSince ? "rgba(0,0,0,0.3)" : "rgba(0,0,0,0.2)",
      color: isSince ? "#60a5fa" : "#888",
      border: "1px solid " + (isSince ? "rgba(96,165,250,0.5)" : "#333"),
      borderRadius: "4px",
      fontSize: "11px",
      fontWeight: "600",
      fontFamily: "inherit",
      outline: "none",
      colorScheme: "dark",
    });
    // Activating "since" rebuilds the selector (to restyle), which detaches the
    // clicked input — so after the rebuild we re-focus the FRESH date input and
    // open its native picker within the same user gesture (showPicker), otherwise
    // the calendar wouldn't appear on the first click.
    const activateSince = () => {
      if (syncMode !== "since") {
        syncMode = "since";
        saveSyncOpts();
        renderSelector();
      }
      const inp = selectorWrap.querySelector('input[type="date"]');
      if (inp) {
        inp.focus();
        try { inp.showPicker(); } catch (_) { /* not supported / no activation */ }
      }
    };
    sinceInput.addEventListener("focus", () => { if (syncMode !== "since") activateSince(); });
    sinceInput.addEventListener("change", () => {
      syncSince = sinceInput.value;
      syncMode = "since";
      saveSyncOpts();
      renderSelector();
    });
    sinceWrap.addEventListener("click", (e) => {
      if (e.target === sinceInput) return;
      activateSince();
    });
    sinceWrap.appendChild(sinceLabel);
    sinceWrap.appendChild(sinceInput);
    selectorWrap.appendChild(sinceWrap);

    updateQuickLabel();
  }
  renderSelector();

  // ── Help Button ─────────────────────────────────────────────

  const helpRow = document.createElement("div");
  Object.assign(helpRow.style, {
    display: "flex",
    justifyContent: "center",
  });

  const helpBtn = document.createElement("button");
  helpBtn.textContent = "?";
  Object.assign(helpBtn.style, {
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    background: "rgba(30,30,50,0.9)",
    color: "#666",
    border: "1px solid #333",
    fontSize: "11px",
    fontWeight: "700",
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "all 0.15s",
    lineHeight: "1",
    padding: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  });

  helpBtn.addEventListener("mouseenter", () => {
    helpBtn.style.color = "#60a5fa";
    helpBtn.style.borderColor = "#60a5fa";
  });
  helpBtn.addEventListener("mouseleave", () => {
    helpBtn.style.color = "#666";
    helpBtn.style.borderColor = "#333";
  });
  helpBtn.addEventListener("click", () => showHelpOverlay());

  helpRow.appendChild(helpBtn);

  // ── Assemble Container ─────────────────────────────────────

  btnContainer.appendChild(quickBtn);
  btnContainer.appendChild(selectorWrap);

  // Divider — Export All is a separate action and ignores the range above.
  const divider = document.createElement("div");
  Object.assign(divider.style, { height: "1px", background: "#333", margin: "3px 0 1px" });
  btnContainer.appendChild(divider);

  btnContainer.appendChild(btn);

  const allCaption = document.createElement("div");
  allCaption.textContent = "your entire GEM history";
  Object.assign(allCaption.style, {
    fontSize: "10px",
    color: "#8a8aa0",
    textAlign: "center",
    marginTop: "-1px",
  });
  btnContainer.appendChild(allCaption);

  btnContainer.appendChild(helpRow);
  document.body.appendChild(btnContainer);

  // ── Progress Overlay ──────────────────────────────────────────

  let overlay = null;

  function createOverlayBase() {
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "fab-stats-overlay";
      Object.assign(overlay.style, {
        position: "fixed",
        top: "0",
        left: "0",
        right: "0",
        bottom: "0",
        zIndex: "99999",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(4px)",
        fontFamily: "system-ui, -apple-system, sans-serif",
      });
      document.body.appendChild(overlay);
    }
    return overlay;
  }

  function showOverlay(status, detail, matchCount, progress) {
    btnContainer.style.display = "none";
    createOverlayBase();

    const spinner =
      '<div style="width:40px;height:40px;border:3px solid #333;border-top:3px solid #60a5fa;border-radius:50%;animation:fab-stats-spin 1s linear infinite;margin:0 auto 16px;"></div>';

    const matchLine = matchCount > 0
      ? '<div style="font-size:28px;font-weight:800;color:#60a5fa;margin-bottom:4px;">' + matchCount + " matches</div>" +
        '<div style="font-size:13px;color:#888;margin-bottom:16px;">found so far</div>'
      : "";

    let progressLine = "";
    if (progress && progress.total > 1) {
      const pct = Math.round((progress.current / progress.total) * 100);
      progressLine =
        '<div style="margin-bottom:16px;">' +
          '<div style="font-size:12px;color:#888;margin-bottom:6px;">Page ' +
          progress.current + " of " + progress.total + "</div>" +
          '<div style="width:100%;height:6px;background:#333;border-radius:3px;overflow:hidden;">' +
            '<div style="width:' + pct + '%;height:100%;background:linear-gradient(90deg,#60a5fa,#3b82f6);border-radius:3px;transition:width 0.3s;"></div>' +
          "</div>" +
        "</div>";
    }

    overlay.innerHTML =
      '<div style="background:#1a1a2e;border:2px solid #60a5fa;border-radius:16px;padding:32px 40px;max-width:420px;width:90%;text-align:center;box-shadow:0 16px 48px rgba(0,0,0,0.6);">' +
      spinner +
      '<div style="font-size:18px;font-weight:700;color:#e8e0cc;margin-bottom:8px;">' + status + "</div>" +
      '<div style="font-size:13px;color:#aaa;margin-bottom:20px;line-height:1.5;">' + detail + "</div>" +
      matchLine +
      progressLine +
      '<div style="font-size:11px;color:#555;margin-top:8px;">Fetching pages in the background \u2014 no navigation needed</div>' +
      "</div>";
  }

  function showCompletionOverlay(matchCount, importUrl, clipboardOk, downloadJson) {
    createOverlayBase();

    const hasAutoImport = importUrl !== FABSTATS_IMPORT_URL;

    let backup = "";
    if (clipboardOk) {
      backup = '<div style="color:#666;font-size:11px;margin-top:12px;">Also copied to clipboard as backup</div>';
    }

    let actionHtml;
    if (hasAutoImport) {
      actionHtml =
        '<a href="' + importUrl + '" target="_blank" style="display:block;padding:14px 24px;background:linear-gradient(135deg,#60a5fa,#3b82f6);color:#fff;border-radius:12px;font-weight:800;font-size:16px;text-decoration:none;margin-bottom:8px;">' +
        "Open FaB Stats Import \u2192</a>" + backup;
    } else {
      actionHtml =
        '<button id="fab-stats-download-json" style="display:block;width:100%;padding:14px 24px;background:linear-gradient(135deg,#60a5fa,#3b82f6);color:#fff;border:none;border-radius:12px;font-weight:800;font-size:16px;cursor:pointer;margin-bottom:8px;">' +
        "\u2B07 Download Match Data</button>" +
        '<div style="color:#aaa;font-size:12px;margin-bottom:12px;line-height:1.5;">' +
        "Large export \u2014 save the file, then upload it on the " +
        '<a href="' + FABSTATS_IMPORT_URL + '" target="_blank" style="color:#60a5fa;text-decoration:underline;">FaB Stats Import</a> page' +
        "</div>" + backup;
    }

    overlay.innerHTML =
      '<div style="background:#1a1a2e;border:2px solid #60a5fa;border-radius:16px;padding:32px 40px;max-width:420px;width:90%;text-align:center;box-shadow:0 16px 48px rgba(0,0,0,0.6);">' +
      '<div style="font-size:48px;margin-bottom:12px;">\u2705</div>' +
      '<div style="font-size:22px;font-weight:800;color:#60a5fa;margin-bottom:4px;">Export Complete!</div>' +
      '<div style="font-size:15px;color:#e8e0cc;margin-bottom:20px;"><strong>' +
      matchCount + " matches</strong> ready to import</div>" +
      actionHtml +
      '<button id="fab-stats-close-overlay" style="margin-top:16px;background:none;border:1px solid #333;color:#888;padding:8px 20px;border-radius:8px;cursor:pointer;font-size:12px;">Close</button>' +
      "</div>";

    const dlBtn = overlay.querySelector("#fab-stats-download-json");
    if (dlBtn && downloadJson) {
      dlBtn.addEventListener("click", () => {
        const blob = new Blob([downloadJson], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "fab-stats-export.json";
        a.click();
        URL.revokeObjectURL(url);
        dlBtn.textContent = "\u2705 Downloaded!";
        dlBtn.style.opacity = "0.7";
      });
    }

    const closeBtn = overlay.querySelector("#fab-stats-close-overlay");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        overlay.remove();
        overlay = null;
        btnContainer.style.display = "";
      });
    }
  }

  function hideOverlay() {
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
    btnContainer.style.display = "";
  }

  function showError(message) {
    createOverlayBase();

    overlay.innerHTML =
      '<div style="background:#1a1a2e;border:2px solid #dc2626;border-radius:16px;padding:32px 40px;max-width:420px;width:90%;text-align:center;box-shadow:0 16px 48px rgba(0,0,0,0.6);">' +
      '<div style="font-size:48px;margin-bottom:12px;">\u274C</div>' +
      '<div style="font-size:18px;font-weight:700;color:#e8e0cc;margin-bottom:8px;">Export Failed</div>' +
      '<div style="font-size:13px;color:#aaa;margin-bottom:20px;line-height:1.5;">' + message + "</div>" +
      '<button id="fab-stats-close-overlay" style="background:none;border:1px solid #333;color:#888;padding:8px 20px;border-radius:8px;cursor:pointer;font-size:12px;">Close</button>' +
      "</div>";

    const closeBtn = overlay.querySelector("#fab-stats-close-overlay");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => hideOverlay());
    }
  }

  function showHelpOverlay() {
    btnContainer.style.display = "none";
    createOverlayBase();

    overlay.innerHTML =
      '<div style="background:#1a1a2e;border:2px solid #60a5fa;border-radius:16px;padding:28px 32px;max-width:440px;width:90%;text-align:left;box-shadow:0 16px 48px rgba(0,0,0,0.6);">' +
        '<div style="font-size:16px;font-weight:800;color:#60a5fa;margin-bottom:14px;text-align:center;">FaB Stats Extension</div>' +

        '<div style="font-size:12px;color:#e8e0cc;font-weight:700;margin-bottom:4px;">Quick Sync <span style="color:#8a8aa0;font-weight:600;">(pick a range)</span></div>' +
        '<div style="font-size:11px;color:#aaa;margin-bottom:8px;line-height:1.6;">' +
          'Sends recent events to FaB Stats to review before importing. Use the range buttons to choose how far back:' +
        '</div>' +
        '<div style="font-size:11px;color:#aaa;margin-bottom:12px;line-height:1.7;padding-left:4px;">' +
          '<span style="color:#60a5fa;font-weight:700;">Latest</span> \u2014 your most recent history page (~10 events). Best right after a tournament.<br>' +
          '<span style="color:#60a5fa;font-weight:700;">Since</span> \u2014 everything on or after a date you pick. Best when you haven\u2019t synced in a while.<br>' +
          '<span style="color:#60a5fa;font-weight:700;">Pages</span> \u2014 a set number of history pages (~10 events each).' +
        '</div>' +

        '<div style="font-size:12px;color:#e8e0cc;font-weight:700;margin-bottom:4px;">Export All</div>' +
        '<div style="font-size:11px;color:#aaa;margin-bottom:12px;line-height:1.6;">' +
          'Your entire GEM history in one go \u2014 also previewed before importing. The range above doesn\u2019t apply here.' +
        '</div>' +

        '<div style="font-size:12px;color:#e8e0cc;font-weight:700;margin-bottom:4px;">Duplicates</div>' +
        '<div style="font-size:11px;color:#aaa;margin-bottom:12px;line-height:1.6;">' +
          'Already-imported matches are automatically skipped \u2014 you can safely re-sync without creating duplicates.' +
        '</div>' +

        '<div style="font-size:12px;color:#e8e0cc;font-weight:700;margin-bottom:4px;">Works on both pages</div>' +
        '<div style="font-size:11px;color:#aaa;margin-bottom:10px;line-height:1.6;">' +
          'Use from your GEM <b>History</b> or <b>Player</b> page. In-progress events are detected automatically.' +
        '</div>' +

        '<div style="text-align:center;margin-top:14px;">' +
          '<button id="fab-stats-close-overlay" style="background:none;border:1px solid #333;color:#888;padding:8px 24px;border-radius:8px;cursor:pointer;font-size:12px;">Got it</button>' +
        '</div>' +
      '</div>';

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) hideOverlay();
    });

    const closeBtn = overlay.querySelector("#fab-stats-close-overlay");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => hideOverlay());
    }
  }

  // ── Button Click Handlers ─────────────────────────────────────

  function disableButtons() {
    btn.disabled = true;
    quickBtn.disabled = true;
    btn.style.opacity = "0.7";
    btn.style.cursor = "wait";
    quickBtn.style.opacity = "0.5";
    quickBtn.style.cursor = "wait";
  }

  function enableButtons() {
    btn.disabled = false;
    quickBtn.disabled = false;
    btn.style.opacity = "1";
    btn.style.cursor = "pointer";
    quickBtn.style.opacity = "1";
    quickBtn.style.cursor = "pointer";
  }

  async function handleExport(quickMode) {
    hideOverlay();
    disableButtons();

    try {
      const label = quickMode ? "Quick Syncing..." : "Fetching match history...";
      showOverlay(label, "Reading page 1", 0);

      const fetchOpts = quickMode ? getSyncOpts() : {};

      const { events: allEvents, gemId } = await FabStatsGem.readHistory(getPage, {
        ...fetchOpts,
        onProgress(current, total, eventCount) {
          showOverlay(label, "Page " + current + " of " + total, eventCount, { current, total });
        },
      });

      if (allEvents.length === 0) {
        showError("No events with match results found on your history page.");
        return;
      }

      const totalMatches = allEvents.reduce((sum, e) => sum + e.matches.length, 0);
      showOverlay("Building export...", allEvents.length + " events, " + totalMatches + " matches", totalMatches);

      const payload = FabStatsGem.toPayload(allEvents, gemId, VERSION);
      await deliverToFabStats(payload, quickMode);
    } catch (err) {
      showError(err.message || String(err));
    } finally {
      enableButtons();
    }
  }

  btn.addEventListener("click", () => handleExport(false));
  quickBtn.addEventListener("click", () => handleExport(true));
})();
