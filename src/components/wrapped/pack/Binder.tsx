"use client";
import { useEffect, useState } from "react";
import { describeCard, type WrappedCard } from "@/lib/wrapped-cards";
import { drawBackFace, drawFace } from "./art";
import css from "./binder.module.css";
import { withFoil } from "./flat";
import { loadFonts } from "./fonts";
import { cardsOf, winRateOf, type PackContents } from "./usePack";

const SCALE = 0.42;
const POCKETS = 9;

const wait = () => new Promise((resolve) => setTimeout(resolve));

function Drawing({ of }: { of: HTMLCanvasElement }) {
  return <span aria-hidden="true" ref={(element) => element?.replaceChildren(of)} className={css.card} />;
}

/** The cards of a pack in the pockets of a binder page: face down until the pack was opened. */
export function Binder({
  contents,
  opened,
  onPick,
}: {
  contents: PackContents;
  opened: boolean;
  /** Without a card: the sealed pack */
  onPick: (card?: WrappedCard["id"]) => void;
}) {
  const [cards, setCards] = useState<{ card: WrappedCard; face?: HTMLCanvasElement; back: HTMLCanvasElement }[]>([]);

  useEffect(() => {
    let current = true;
    (async () => {
      const list = await cardsOf(contents, winRateOf(contents));
      const fonts = await loadFonts(JSON.stringify([list, contents.playerName]));
      const pack = { ...contents, cards: list };
      if (!current) return;
      const drawn = list.map((card) => ({
        card,
        face: undefined as HTMLCanvasElement | undefined,
        back: drawBackFace(contents.year, fonts, { scale: SCALE }),
      }));
      setCards(drawn);
      if (!opened) return;
      for (let i = 0; i < list.length; i++) {
        const side = {
          front: await drawFace(pack, i, fonts, SCALE),
          foil: await drawFace(pack, i, fonts, SCALE, true),
        };
        if (!current) return;
        drawn[i] = { ...drawn[i], face: i === list.length - 1 ? withFoil(side) : side.front };
        setCards([...drawn]);
        await wait();
      }
    })().catch((error) => console.error("The binder stays empty", error));
    return () => {
      current = false;
    };
  }, [contents, opened]);

  return (
    <ul className={css.page}>
      {Array.from({ length: Math.max(POCKETS, cards.length) }, (_, i) => {
        const { card, face, back } = cards[i] ?? {};
        return (
          <li key={card?.id ?? i} className={css.pocket}>
            {card && back && (
              <button
                type="button"
                onClick={() => onPick(opened ? card.id : undefined)}
                aria-label={opened ? describeCard(card) : "A card that lies face down. Open the pack."}
                className={css.slot}
              >
                <span className={`${css.turn} ${face ? css.faceUp : ""}`}>
                  <Drawing of={back} />
                  {face && <Drawing of={face} />}
                </span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
