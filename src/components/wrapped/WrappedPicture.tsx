"use client";
import { getHeroByName, getHeroPortraitUrl, resolveHeroName } from "@/lib/heroes";
import { cdnImageUrl } from "@/lib/image-cdn";
import { buildOptimizedImageUrl } from "@/lib/profile-backgrounds";
import { CardBackgroundPattern, OrnamentalDivider } from "@/components/share/CardOrnaments";
import { getWrappedHighlights, type WrappedStats } from "@/lib/wrapped";

// Its own colors: a picture that leaves the site looks the same in every theme
const C = {
  ground: "#12100a",
  border: "#4a3c1c",
  gold: "#f0bd55",
  text: "#f7f1e1",
  muted: "#b3a583",
  win: "#4ade80",
};

/** Four to five, the format that feeds show in full. */
export const PICTURE_WIDTH = 380;
export const PICTURE_HEIGHT = 475;

/** What other share cards use, too */
const KEY_ART = buildOptimizedImageUrl("/backgrounds/fab-official/monarch-key-art.webp", 1080, 70);

/** The main hero fills the top. Without a portrait of them, as for the newest ones, it's the
 *  key art: their card art is on a site that doesn't let it into a saved picture. */
function Backdrop({ heroName }: { heroName?: string }) {
  const hero = heroName ? getHeroByName(resolveHeroName(heroName) || heroName) : undefined;
  const portrait = hero ? getHeroPortraitUrl(hero.name) : null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={heroName}
      src={portrait ? cdnImageUrl(portrait, { w: 900, q: 80 }) : KEY_ART}
      alt=""
      className="absolute inset-x-0 top-0 h-[300px] w-full object-cover"
      style={{ objectPosition: "50% 12%" }}
      onError={(e) => {
        if (e.currentTarget.getAttribute("src") !== KEY_ART) e.currentTarget.src = KEY_ART;
      }}
    />
  );
}

/** The year in one picture. It shows no other player's name: whoever posts it, posts only about themselves. */
export function WrappedPicture({ year, playerName, stats, showWinRate = true }: {
  year: string;
  playerName?: string;
  stats: WrappedStats;
  showWinRate?: boolean;
}) {
  const { record, mostPlayedHero: hero } = stats;
  const numbers = [
    { label: stats.totalMatches === 1 ? "Match" : "Matches", value: stats.totalMatches.toLocaleString("en-US") },
    { label: stats.totalEvents === 1 ? "Event" : "Events", value: stats.totalEvents.toLocaleString("en-US") },
    showWinRate
      ? { label: "Win rate", value: `${record.winRate.toFixed(1).replace(".0", "")}%`, color: record.winRate >= 50 ? C.win : undefined }
      : { label: record.wins === 1 ? "Win" : "Wins", value: record.wins.toLocaleString("en-US") },
  ];

  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-xl border"
      style={{ width: PICTURE_WIDTH, height: PICTURE_HEIGHT, backgroundColor: C.ground, borderColor: C.border, color: C.text }}
    >
      <Backdrop heroName={hero?.name} />
      <div
        className="absolute inset-x-0 top-0 h-[301px]"
        style={{ background: `linear-gradient(180deg, ${C.ground}59 0%, ${C.ground}00 22%, ${C.ground}00 38%, ${C.ground}D9 72%, ${C.ground} 100%)` }}
      />
      <CardBackgroundPattern color={C.gold} id="wrapped" />

      <div className="relative mt-auto px-6 pb-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em]" style={{ color: C.gold }}>Flesh and Blood</p>
        <p className="mt-0.5 text-[40px] font-black leading-none tracking-tight" style={{ color: C.gold }}>{year} Wrapped</p>
        {playerName && <p className="mt-2 truncate text-lg font-bold leading-tight">{playerName}</p>}
        {hero && (
          <p className={`${playerName ? "mt-0.5" : "mt-2.5"} truncate text-xs`} style={{ color: C.muted }}>
            Main hero: <span className="font-semibold" style={{ color: C.text }}>{hero.name}</span>, {hero.matches.toLocaleString("en-US")} match{hero.matches === 1 ? "" : "es"}
          </p>
        )}

        <div className="mt-3.5 grid grid-cols-3 text-center">
          {numbers.map(({ label, value, color }) => (
            <div key={label}>
              <p className="text-[26px] font-black leading-none tabular-nums" style={{ color }}>{value}</p>
              <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.14em]" style={{ color: C.muted }}>{label}</p>
            </div>
          ))}
        </div>

        <OrnamentalDivider color={C.gold} className="my-2" />

        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
          {getWrappedHighlights(stats).map(({ label, value }) => (
            <div key={label} className="flex items-baseline justify-between gap-2">
              <span className="whitespace-nowrap text-[11px]" style={{ color: C.muted }}>{label}</span>
              <span className="truncate text-[13px] font-bold tabular-nums">{value}</span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-center text-[11px] font-semibold tracking-wide" style={{ color: C.gold }}>
          Get yours: fabstats.net/wrapped
        </p>
      </div>
    </div>
  );
}
