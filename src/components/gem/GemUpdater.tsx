"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useGemPlayer, useGemUpdate } from "@/hooks/useGemUpdate";
import { findExtension } from "@/lib/gem-extension";
import { getGemState, hearFromOtherTab, isDue, showExtension, showGemFor } from "@/lib/gem-update-state";
import { forgetMatches } from "@/lib/match-store";

/** Not here: an import is under way, or somebody is signing in. */
const BUSY = ["/import", "/share", "/login", "/auth", "/setup"];

/**
 * In the frame around every page: finds out whether the browser has our extension, and looks for
 * new matches on GEM now and then, if the player has turned that on. Shows nothing itself.
 */
export function GemUpdater() {
  const { user } = useAuth();
  const who = useGemPlayer();
  const router = useRouter();
  const pathname = usePathname();
  const { extension, memory, look } = useGemUpdate();

  useEffect(() => showGemFor(who), [who]);

  useEffect(() => {
    if (!who) return;
    let current = true;
    findExtension().then((version) => current && showExtension(version));
    return () => {
      current = false;
    };
  }, [who]);

  const lookRef = useRef(async () => {});
  useEffect(() => {
    lookRef.current = async () => {
      if (document.visibilityState !== "visible" || BUSY.some((path) => pathname.startsWith(path))) return;
      if (getGemState().reading || !isDue(getGemState(), Date.now())) return;
      const { signingIn } = getGemState();
      const count = await look();
      // They went over to GEM for this, so they want to know that it worked
      if (count === 0 && signingIn) toast.success("You're up to date with GEM");
      // The home page shows them itself
      if (!count || window.location.pathname === "/") return;
      toast.success(`${count} new match${count === 1 ? "" : "es"} from GEM`, {
        action: { label: count === 1 ? "See it" : "See them", onClick: () => router.push("/") },
      });
    };
  }, [look, pathname, router]);

  // A moment after the page is there, and whenever the player comes back to it
  useEffect(() => {
    if (!who || !extension || !memory.on) return;
    const lookIfDue = () => void lookRef.current();
    const start = setTimeout(lookIfDue, 1500);
    document.addEventListener("visibilitychange", lookIfDue);
    return () => {
      clearTimeout(start);
      document.removeEventListener("visibilitychange", lookIfDue);
    };
  }, [who, extension, memory.on, pathname]);

  useEffect(() => {
    const hear = (event: StorageEvent) => {
      if (hearFromOtherTab(event)) forgetMatches(user?.uid ?? "guest");
    };
    window.addEventListener("storage", hear);
    return () => window.removeEventListener("storage", hear);
  }, [user]);

  return null;
}
