"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { useGemUpdate } from "@/hooks/useGemUpdate";
import { FirefoxAccess } from "./FirefoxAccess";
import { GemStateLine } from "./GemState";

const never = () => () => {};
const inFirefox = () => navigator.userAgent.includes("Firefox/");

/** The switch for the updates from GEM, on the settings page. */
export function GemSetting() {
  const { extension, memory, setOn } = useGemUpdate();
  const firefox = useSyncExternalStore(never, inFirefox, () => false);
  return (
    <div id="gem" className="rounded-lg border border-fab-border bg-fab-surface p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-fab-text">Updates from GEM</h2>
          <p className="mt-1 text-xs leading-5 text-fab-dim">
            When you open FaB Stats in this browser, our extension looks at your history on GEM and adds new matches. It
            uses your own sign-in there, and your password stays with GEM.
          </p>
        </div>
        {extension && <Switch checked={!!memory.on} onCheckedChange={(on) => setOn(on)} label="Updates from GEM" />}
      </div>
      {extension && memory.on && <GemStateLine className="mt-3 border-t border-fab-border pt-3" />}
      {!extension && (
        <div className="mt-3 space-y-2 text-xs leading-5 text-fab-muted">
          <p>
            This needs the browser extension, version 2.6 or newer, on a computer.{" "}
            <Link href="/import" className="font-semibold text-fab-gold hover:underline">
              Get it on the import page
            </Link>
            . If you have an older one, your browser updates it by itself.
          </p>
          {firefox && (
            <p>
              Had it before? <FirefoxAccess />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
