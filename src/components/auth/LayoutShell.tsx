"use client";
import { usePathname } from "next/navigation";
import { AuthGuard } from "./AuthGuard";

/** Their layout.tsx puts a text beside the guard (PageWithText), and the text mustn't wait for it. */
const HAS_OWN_GUARD = new Set([
  "/import",
  "/tierlist",
  "/fabdoku",
  "/crossword",
  "/heroguesser",
  "/matchupmania",
  "/connections",
  "/timeline",
  "/trivia",
  "/shadowstrike",
]);

function isPublicPath(pathname: string): boolean {
  // Have their own check: visitors get their page at once (components/home/Home.tsx)
  if (pathname === "/" || pathname === "/wrapped") return true;
  // Links to foils: most who open one are new here, and the foil is in the page already
  if (pathname.startsWith("/wrapped/")) return true;
  if (pathname === "/login" || pathname === "/auth/action") return true;
  if (pathname.startsWith("/player/")) return true;
  if (pathname === "/search") return true;
  if (pathname === "/privacy") return true;
  if (pathname === "/terms") return true;
  if (pathname === "/changelog") return true;
  if (pathname === "/docs") return true;
  if (pathname === "/achievements") return true;
  if (pathname === "/opponents/nemesis") return true;
  if (pathname === "/opponents/rivalry") return true;
  if (pathname === "/achievements/best-finish") return true;
  if (pathname.startsWith("/deck")) return true;
  // Read-only community surfaces render a guest view anyway — gating them
  // behind auth resolution just added a blank "Loading..." beat before every
  // cold load.
  if (pathname === "/leaderboard") return true;
  if (pathname === "/meta" || pathname.startsWith("/meta/")) return true;
  if (pathname === "/matchups") return true;
  if (pathname === "/heroes" || pathname.startsWith("/heroes/")) return true;
  if (pathname === "/archive") return true;
  if (pathname === "/extras") return true;
  if (pathname === "/discover") return true;
  if (pathname === "/players") return true;
  if (pathname === "/leagues" || pathname.startsWith("/leagues/")) return true;
  if (pathname === "/stores" || pathname.startsWith("/stores/")) return true;
  if (pathname === "/teams" || pathname.startsWith("/teams/")) return true;
  if (pathname === "/games" || pathname === "/support" || pathname === "/bookmarklet") return true;
  return HAS_OWN_GUARD.has(pathname);
}

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isPublicPath(pathname)) return <>{children}</>;
  return <AuthGuard>{children}</AuthGuard>;
}
