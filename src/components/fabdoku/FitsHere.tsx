import type { ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { getCardById } from "@/lib/cards";
import { getHeroByName } from "@/lib/heroes";
import type { CardInfo } from "@/types";
import { CardLine, HeroLine } from "./PickLine";

interface Line {
  name: string;
  isYours: boolean;
  show: ReactNode;
}

function heroLines(names: string[], yours: string | null): Line[] {
  return names.flatMap((name) => {
    const hero = getHeroByName(name);
    const isYours = name === yours;
    return hero ? [{ name, isYours, show: <HeroLine hero={hero} isMarked={isYours} /> }] : [];
  });
}

/** The colors of a card share a line. */
function cardLines(ids: string[], yours: string | null): Line[] {
  const byName = new Map<string, CardInfo[]>();
  for (const id of ids) {
    const card = getCardById(id);
    if (card) byName.set(card.name, [...(byName.get(card.name) ?? []), card]);
  }
  return [...byName].map(([name, cards]) => {
    const mine = cards.find((card) => card.cardIdentifier === yours);
    const pitches = cards.flatMap(({ pitch }) => pitch ?? []).sort();
    return {
      name,
      isYours: !!mine,
      show: <CardLine card={mine ?? cards[0]} pitches={pitches} isMarked={!!mine} />,
    };
  });
}

/** What could have stood in a cell, once the game is over. */
export function FitsHere({
  kind,
  answers,
  yours,
  title,
  onClose,
}: {
  kind: "hero" | "card";
  /** Names of heroes or ids of cards */
  answers: string[];
  /** The one that the player put there */
  yours: string | null;
  title: string;
  onClose: () => void;
}) {
  const lines = (kind === "hero" ? heroLines : cardLines)(answers, yours).sort(
    (a, b) => Number(b.isYours) - Number(a.isYours) || a.name.localeCompare(b.name),
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={`${answers.length} ${kind === "hero" ? "heroes fit" : "cards fit"} here.`}
      className="max-w-sm"
    >
      <ul className="-mx-4 max-h-[50vh] overflow-y-auto border-t border-fab-border sm:-mx-6">
        {lines.map(({ name, isYours, show }) => (
          // A cell of the card puzzle can have hundreds: the browser only draws those in view
          <li
            key={name}
            className="flex items-center gap-3 px-4 py-2.5 [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto] sm:px-6"
          >
            {show}
            {isYours && <span className="text-[10px] font-medium text-fab-dim">Your pick</span>}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
