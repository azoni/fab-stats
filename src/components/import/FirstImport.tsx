"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Globe, Monitor, Smartphone, Tablet } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useMatches } from "@/hooks/useMatches";
import { storeFor, type Device } from "@/lib/device";
import { STORE_PAGES } from "@/lib/gem-extension";
import { copyText, hasShareSheet, shareLink } from "@/lib/share-image";

const GEM_HISTORY = "https://gem.fabtcg.com/profile/history/";
const THIS_PAGE = "https://www.fabstats.net/import";

const BUTTON = "inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm transition-colors";
const GOLD = `${BUTTON} bg-fab-gold font-bold text-fab-bg hover:bg-fab-gold-light`;
const PLAIN = `${BUTTON} border border-fab-border font-semibold text-fab-text hover:border-fab-gold/45 hover:text-fab-gold`;
const LINK = "font-semibold text-fab-gold hover:underline";

/**
 * On the import page, for somebody without a match here: the way that suits the device they have
 * in front of them, and what to do first. Golden is only ever the next thing to press. For visitors
 * that's the account, above this.
 */
export function FirstImport({ device }: { device: Device }) {
  const { refreshMatches } = useMatches();
  const store = storeFor(device);

  // The matches come in through a new tab. Whoever returns to this one is no newcomer any more.
  useEffect(() => {
    const isBack = () => {
      if (document.visibilityState === "visible") refreshMatches().catch(() => {});
    };
    document.addEventListener("visibilitychange", isBack);
    return () => document.removeEventListener("visibilitychange", isBack);
  }, [refreshMatches]);

  return store ? <WithExtension device={device} store={store} /> : <WithBookmark device={device} />;
}

function Frame({ columns, children }: { columns: string; children: ReactNode }) {
  return (
    <ol
      aria-label="Your first import"
      className={`grid divide-fab-border/60 rounded-lg border border-fab-gold/40 bg-fab-surface ${columns}`}
    >
      {children}
    </ol>
  );
}

function Part({ mark, title, children }: { mark: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-3 p-4 text-sm leading-6 text-fab-muted sm:p-5">
      <h2 className="flex items-center gap-3 text-base font-bold text-fab-text">
        {mark}
        {title}
      </h2>
      {children}
    </li>
  );
}

function StepNumber({ children, isNext }: { children: number; isNext: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-black ${
        isNext ? "border-fab-gold bg-fab-gold/20 text-fab-gold" : "border-fab-border bg-fab-bg text-fab-muted"
      }`}
    >
      {children}
    </span>
  );
}

function Outside({ href, className, onClick, children }: Record<"href" | "className", string> & OutsideProps) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>
      {children}
      <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
    </a>
  );
}
interface OutsideProps {
  onClick?: () => void;
  children: ReactNode;
}

/** Once the extension is there, GemImport takes the place of this with a single button. That needs
 *  version 2.6. With an older one it goes on with the second step. */
function WithExtension({ device, store }: { device: Device; store: keyof typeof STORE_PAGES }) {
  const { user, isGuest } = useAuth();
  const [wasInStore, setWasInStore] = useState(false);
  const next = !user && !isGuest ? 0 : wasInStore ? 2 : 1;
  const button = (step: number) => `mt-auto ${step === next ? GOLD : PLAIN}`;
  const isEdge = device.browser === "edge";

  return (
    <Frame columns="divide-y xl:grid-cols-3 xl:divide-x xl:divide-y-0">
      <Part mark={<StepNumber isNext={next === 1}>{1}</StepNumber>} title="Add the free extension">
        <p>
          It reads your match history on GEM with your own sign-in there. Your password stays with GEM. Once it&apos;s
          added, come back here.{isEdge && " If Edge asks, allow extensions from other stores."}
        </p>
        <Outside href={STORE_PAGES[store]} onClick={() => setWasInStore(true)} className={button(1)}>
          Add to {store === "firefox" ? "Firefox" : isEdge ? "Edge" : "Chrome"}
        </Outside>
      </Part>
      <Part mark={<StepNumber isNext={next === 2}>{2}</StepNumber>} title='Press "Export All" on GEM'>
        <p>
          The button is at the bottom right of your GEM history. When it&apos;s done, press &quot;Open FaB Stats
          Import&quot;.
        </p>
        <Outside href={GEM_HISTORY} className={button(2)}>
          Open my GEM history
        </Outside>
      </Part>
      <Part mark={<StepNumber isNext={false}>{3}</StepNumber>} title="Check your matches">
        <p>
          They open here in a new tab. Nothing is saved before you press Import. Heroes that GEM doesn&apos;t know can
          wait, and after your next event only the new matches come in.
        </p>
      </Part>
    </Frame>
  );
}

/** Phones, tablets and Safari can't have the extension. */
function WithBookmark({ device }: { device: Device }) {
  const { user, isGuest } = useAuth();
  const [copied, setCopied] = useState(false);
  const isComputer = device.type === "computer";
  const name = device.type === "phone" ? "phone" : device.apple ? "iPad" : "tablet";
  const Icon = isComputer ? Globe : device.type === "phone" ? Smartphone : Tablet;
  // Elsewhere on a phone, a bookmark may not do anything
  const elsewhere = !isComputer && device.browser !== "safari" && device.browser !== "chrome";

  async function sendLink() {
    if (hasShareSheet() && (await shareLink({ title: "FaB Stats", text: "Import my matches", url: THIS_PAGE }))) return;
    if (!(await copyText(THIS_PAGE))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }

  return (
    <Frame columns="divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
      <Part
        mark={<Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-fab-gold" />}
        title={isComputer ? "In this browser" : `On this ${name}`}
      >
        {elsewhere ? (
          <p>
            Save a bookmark once, in {device.apple ? "Safari" : "Chrome"}. Then open your GEM history there, tap the
            bookmark, and your matches open on FaB Stats.
          </p>
        ) : (
          <p>
            Save a bookmark once. Then open{" "}
            <a href={GEM_HISTORY} target="_blank" rel="noopener noreferrer" className={LINK}>
              your GEM history
            </a>
            , {isComputer ? "click" : "tap"} the bookmark, and your matches open here.
          </p>
        )}
        <Link href="/bookmarklet" className={`mt-auto ${user || isGuest ? GOLD : PLAIN}`}>
          Set up the bookmark
        </Link>
      </Part>
      <Part
        mark={<Monitor aria-hidden="true" className="h-5 w-5 shrink-0 text-fab-gold" />}
        title={isComputer ? "In Chrome, Edge or Firefox" : "On a computer"}
      >
        <p>
          Quicker, if you have one at hand: sign in to FaB Stats there and add the free extension.{" "}
          {!isComputer &&
            (user ? "Your matches then show up here, too." : "With an account, your matches then show up here, too.")}
        </p>
        <button type="button" onClick={() => void sendLink()} className={`mt-auto ${PLAIN}`}>
          {copied ? "Link copied" : isComputer ? "Copy the link" : "Send myself the link"}
        </button>
      </Part>
    </Frame>
  );
}
