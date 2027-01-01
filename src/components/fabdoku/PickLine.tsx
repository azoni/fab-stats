import { getHeroPortraitUrl } from "@/lib/heroes";
import { cdnImageUrl, HERO_THUMB_PX, heroThumbUrl, nextHeroPicture, swapToOriginalOnce } from "@/lib/image-cdn";
import type { CardInfo, HeroInfo } from "@/types";

const PICTURE = "h-8 w-8 shrink-0 rounded object-cover";

/** The color of a card by what it pitches for */
export const PITCH: Record<number, { name: string; dot: string }> = {
  1: { name: "Red", dot: "bg-red-500" },
  2: { name: "Yellow", dot: "bg-yellow-400" },
  3: { name: "Blue", dot: "bg-blue-500" },
  4: { name: "Purple", dot: "bg-purple-500" },
};

/** A hero in a list of FaBdoku: picture, name and what it is. */
export function HeroLine({ hero, isMarked }: { hero: HeroInfo; isMarked: boolean }) {
  const portrait = getHeroPortraitUrl(hero.name);
  return (
    <>
      <img
        src={heroThumbUrl(portrait || hero.imageUrl)}
        alt=""
        loading="lazy"
        className={`${PICTURE} object-top`}
        onError={(e) => {
          nextHeroPicture(e.currentTarget, portrait, heroThumbUrl(hero.imageUrl));
        }}
      />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${isMarked ? "text-fab-gold" : "text-fab-text"}`}>{hero.name}</p>
        <p className="truncate text-[11px] text-fab-dim">
          {[hero.classes.join(" / "), hero.talents.join(", "), hero.young && "Young"].filter(Boolean).join(" · ")}
        </p>
      </div>
    </>
  );
}

/** A card in a list of FaBdoku, with a dot for each of its colors. */
export function CardLine({ card, pitches, isMarked }: { card: CardInfo; pitches: number[]; isMarked: boolean }) {
  const classes = card.classes.filter((c) => c !== "Generic").join(" / ");
  return (
    <>
      {card.imageUrl ? (
        <img
          src={cdnImageUrl(card.imageUrl, { w: HERO_THUMB_PX })}
          alt=""
          loading="lazy"
          className={`${PICTURE} object-[center_25%]`}
          onError={(e) => {
            swapToOriginalOnce(e.currentTarget, card.imageUrl);
          }}
        />
      ) : (
        <div className={`${PICTURE} flex items-center justify-center bg-fab-surface-hover`}>
          <span className="text-[8px] text-fab-dim">{card.name.charAt(0)}</span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {pitches.map((pitch) => (
            <div
              key={pitch}
              role="img"
              aria-label={PITCH[pitch]?.name}
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${PITCH[pitch]?.dot}`}
            />
          ))}
          <p className={`truncate text-sm font-medium ${isMarked ? "text-fab-gold" : "text-fab-text"}`}>{card.name}</p>
        </div>
        <p className="truncate text-[11px] text-fab-dim">
          {[card.types[0], classes, card.cost != null && `Cost ${card.cost}`].filter(Boolean).join(" · ")}
        </p>
      </div>
    </>
  );
}
