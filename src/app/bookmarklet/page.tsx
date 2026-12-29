"use client";
import { useState } from "react";
import { BookmarkletLink } from "@/components/import/BookmarkletLink";

const BOOKMARKLET_CODE = `javascript:void(function(){var s=document.createElement('script');s.id='fab-stats-bookmarklet';s.src='https://www.fabstats.net/bookmarklet.js?v=2';document.body.appendChild(s)})()`;

export default function BookmarkletPage() {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(BOOKMARKLET_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = BOOKMARKLET_CODE;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="max-w-2xl mx-auto relative z-10">
      <h1 className="text-2xl font-bold text-fab-gold mb-2">Quick Sync Bookmarklet</h1>
      <p className="text-fab-muted text-sm mb-6">
        Import your whole GEM match history with a single tap, without an extension. Works on phones and computers.
      </p>

      {/* How it works — always first */}
      <div className="bg-fab-bg/95 backdrop-blur-sm border border-fab-border rounded-lg p-4 mb-6">
        <h2 className="text-sm font-semibold text-fab-text mb-3">How it works</h2>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="w-10 h-10 rounded-full bg-fab-gold/15 flex items-center justify-center mx-auto mb-1.5">
              <span className="text-fab-gold font-bold text-sm">1</span>
            </div>
            <p className="text-xs text-fab-muted">Set up the bookmarklet once</p>
          </div>
          <div>
            <div className="w-10 h-10 rounded-full bg-fab-gold/15 flex items-center justify-center mx-auto mb-1.5">
              <span className="text-fab-gold font-bold text-sm">2</span>
            </div>
            <p className="text-xs text-fab-muted">Open your GEM history and tap it</p>
          </div>
          <div>
            <div className="w-10 h-10 rounded-full bg-fab-gold/15 flex items-center justify-center mx-auto mb-1.5">
              <span className="text-fab-gold font-bold text-sm">3</span>
            </div>
            <p className="text-xs text-fab-muted">Check your matches here and import them</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        {/* Mobile Setup: on larger screens it comes second */}
        <div className="bg-fab-bg/95 backdrop-blur-sm border border-fab-border rounded-lg p-4 mb-4 md:order-1">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-md bg-pink-400/15 flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-pink-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <h2 className="text-sm font-semibold text-fab-text">Mobile Setup</h2>
          </div>

          {/* Step 1 */}
          <div className="mb-4">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-fab-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                <span className="text-fab-gold text-xs font-bold">1</span>
              </div>
              <div className="flex-1">
                <p className="text-sm text-fab-text font-medium">Copy the bookmarklet code</p>
                <button
                  onClick={handleCopy}
                  className="mt-2 w-full py-2.5 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors text-sm"
                >
                  {copied ? "Copied!" : "Copy Bookmarklet Code"}
                </button>
              </div>
            </div>
          </div>

          {/* Step 2 */}
          <div className="mb-4">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-fab-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                <span className="text-fab-gold text-xs font-bold">2</span>
              </div>
              <div className="flex-1">
                <p className="text-sm text-fab-text font-medium">Bookmark this page</p>
                <p className="text-xs text-fab-muted mt-0.5">
                  In your browser&apos;s menu, choose &quot;Add Bookmark&quot; or &quot;Add to Bookmarks&quot;.
                </p>
              </div>
            </div>
          </div>

          {/* Step 3 */}
          <div className="mb-4">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-fab-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                <span className="text-fab-gold text-xs font-bold">3</span>
              </div>
              <div className="flex-1">
                <p className="text-sm text-fab-text font-medium">Edit the bookmark</p>
                <p className="text-xs text-fab-muted mt-0.5">
                  Name it <strong className="text-fab-text">FaB Stats Sync</strong> and replace its address with the copied code.
                </p>
                <div className="mt-1 space-y-1.5">
                  <div className="bg-fab-surface rounded-md px-3 py-2 border border-fab-border">
                    <p className="text-xs text-fab-muted"><strong className="text-fab-text">iPhone:</strong> open your bookmarks, touch and hold the new one, then tap Edit</p>
                  </div>
                  <div className="bg-fab-surface rounded-md px-3 py-2 border border-fab-border">
                    <p className="text-xs text-fab-muted"><strong className="text-fab-text">Android:</strong> ⋮ → Bookmarks → ⋮ next to the new one → Edit</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 4 */}
          <div>
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-fab-gold/20 flex items-center justify-center shrink-0 mt-0.5">
                <span className="text-fab-gold text-xs font-bold">4</span>
              </div>
              <div className="flex-1">
                <p className="text-sm text-fab-text font-medium">Open GEM and tap the bookmark</p>
                <div className="mt-1 mb-2 space-y-1.5">
                  <div className="bg-fab-surface rounded-md px-3 py-2 border border-fab-border">
                    <p className="text-xs text-fab-muted"><strong className="text-fab-text">Safari:</strong> on your GEM history, open your bookmarks and tap FaB Stats Sync</p>
                  </div>
                  <div className="bg-fab-surface rounded-md px-3 py-2 border border-fab-border">
                    <p className="text-xs text-fab-muted"><strong className="text-fab-text">Chrome:</strong> on your GEM history, type &quot;FaB Stats Sync&quot; in the address bar and tap the bookmark in the list below it. Chrome may not start it from the bookmarks menu</p>
                  </div>
                </div>
                <a
                  href="https://gem.fabtcg.com/profile/history/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md font-medium bg-teal-500/15 text-teal-400 hover:bg-teal-500/25 transition-colors text-sm border border-teal-500/30"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  Open GEM History
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Setup */}
        <div className="bg-fab-bg/95 backdrop-blur-sm border border-fab-border rounded-lg p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-md bg-blue-400/15 flex items-center justify-center">
              <svg className="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h2 className="text-sm font-semibold text-fab-text">Desktop Setup</h2>
          </div>

          <p className="text-sm text-fab-muted mb-2">
            <span className="text-fab-gold font-bold">Option 1:</span> Drag this button to your bookmarks bar:
          </p>
          <div className="flex items-center gap-3 mb-4">
            <BookmarkletLink
              code={BOOKMARKLET_CODE}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors text-sm cursor-grab active:cursor-grabbing"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              FaB Stats Sync
            </BookmarkletLink>
            <span className="text-xs text-fab-muted">Drag me to your bookmarks bar</span>
          </div>

          <p className="text-sm text-fab-muted mb-2">
            <span className="text-fab-gold font-bold">Option 2:</span> Copy and paste manually:
          </p>
          <ol className="text-xs text-fab-muted space-y-1 ml-4 mb-3 list-decimal list-inside">
            <li>Right-click your bookmarks bar &rarr; &quot;Add bookmark&quot;</li>
            <li>Name it <strong className="text-fab-text">FaB Stats Sync</strong></li>
            <li>Paste the copied code as the URL</li>
          </ol>
          <button
            onClick={handleCopy}
            className="px-4 py-2 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light transition-colors text-sm"
          >
            {copied ? "Copied!" : "Copy Bookmarklet Code"}
          </button>
        </div>
      </div>

      {/* Tips */}
      <div className="bg-fab-bg/95 backdrop-blur-sm border border-fab-border rounded-lg p-4 mb-4">
        <h2 className="text-sm font-semibold text-fab-text mb-2">Tips</h2>
        <ul className="space-y-1.5 text-xs text-fab-muted">
          <li className="flex gap-2">
            <span className="text-fab-gold shrink-0">•</span>
            <span>After your next event, tap it again. Your newest events are read first, so you can import them without waiting for the rest. Matches you already have are skipped.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-fab-gold shrink-0">•</span>
            <span>Events that are still running come along, too, for example if you dropped early or the store hasn&apos;t closed the event.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-fab-gold shrink-0">•</span>
            <span>It takes your heroes from your decklists on GEM. Where GEM has none, you can set the hero here, before the import or later.</span>
          </li>
        </ul>
      </div>

      {/* FAQ */}
      <div className="bg-fab-bg/95 backdrop-blur-sm border border-fab-border rounded-lg p-4">
        <h2 className="text-sm font-semibold text-fab-text mb-3">FAQ</h2>
        <div className="space-y-3">
          <div>
            <p className="text-sm text-fab-muted font-medium">Is it safe?</p>
            <p className="text-xs text-fab-muted">It runs when you tap it, and only on GEM. There it reads your match history and your GEM ID, in your own browser and with your own sign-in: FaB Stats never sees your GEM password. Nothing is saved until you press Import.</p>
          </div>
          <div>
            <p className="text-sm text-fab-muted font-medium">How is this different from the extension?</p>
            <p className="text-xs text-fab-muted">Both read your whole history. The extension puts its buttons on your GEM page and can fetch events since a date you choose, but it only works on computers. The bookmarklet also works on phones, with nothing to install.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
