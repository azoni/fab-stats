"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FriendFoil } from "@/components/wrapped/FriendFoil";
import { Questions } from "@/components/wrapped/Questions";
import { WrappedInvite } from "@/components/wrapped/WrappedInvite";
import { useAuth } from "@/contexts/AuthContext";
import { isLinkId, type SharedLink } from "@/lib/wrapped-link";

/** Null: there is no such link, or not any more. */
async function findLink(id: string): Promise<SharedLink | null> {
  if (!isLinkId(id)) return null;
  // It came with the page. Only if that went wrong it's asked for.
  const here = document.querySelector(`#shared-foil[data-link="${id}"]`)?.textContent;
  if (here) return JSON.parse(here);
  const answer = await fetch(`/.netlify/functions/wrapped-link?id=${id}`);
  return answer.ok ? answer.json() : null;
}

/** What people see who open the link to somebody's foil */
export function SharedFoilPage({ season, players }: { season: string | null; players: number }) {
  // The build only knows the page as "/wrapped/_"
  const id = usePathname().split("/")[2] ?? "";
  const { user, isGuest } = useAuth();
  const [link, setLink] = useState<SharedLink | null>();

  useEffect(() => {
    let current = true;
    findLink(id).then(
      (found) => current && setLink(found),
      () => current && setLink(null),
    );
    return () => {
      current = false;
    };
  }, [id]);

  // The page came with this title, but the one of the build takes over when it comes alive
  useEffect(() => {
    if (link) document.title = link.title;
  }, [link]);

  return (
    <>
      {link === null ? (
        <>
          <p role="status" className="mb-4 px-1 text-base text-fab-muted">
            There is no foil behind this link any more. But there is one with your name on it:
          </p>
          <WrappedInvite year={season} signedIn={!!user || isGuest} asPage />
        </>
      ) : (
        <FriendFoil id={id} link={link} season={season} />
      )}
      <Questions season={season} players={players} />
    </>
  );
}
