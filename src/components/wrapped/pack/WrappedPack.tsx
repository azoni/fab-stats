"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { ChevronLeft, X } from "lucide-react";
import { logActivity } from "@/lib/activity-log";
import { finishLine } from "@/lib/big-finishes";
import { describeCard, isFoil } from "@/lib/wrapped-cards";
import { PackingText } from "../Packing";
import { packFonts } from "./fonts";
import { expectLink } from "./link";
import plates from "../plates.module.css";
import css from "./pack.module.css";
import { canEncode } from "./share";
import { SharePanel } from "./SharePanel";
import { usePack, type PackContents } from "./usePack";

const size = () => ({ w: window.innerWidth, h: window.innerHeight });

export interface WrappedPackProps extends PackContents {
  /** Made-up numbers, for people without a pack of their own: where to get one */
  example?: { href: string };
  /** Something to say beside the year card */
  hint?: React.ReactNode;
  onOpen?: () => void;
  onClose: () => void;
}

/** A player's year as a booster pack, over the whole screen: tear it open, go through the cards,
 *  turn over the foil, share it. */
export function WrappedPack({ example, hint, onOpen, onClose, ...contents }: WrappedPackProps) {
  const { year, stats } = contents;
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [box, setBox] = useState(size);
  const beside = useRef(false);

  const getInsets = useCallback(() => {
    const { offsetWidth = 0, offsetHeight = 0 } = panel.current ?? {};
    // The upper part of the panel is only a shade
    return beside.current
      ? { top: 12, bottom: 12, left: 0, right: offsetWidth }
      : { top: 44, bottom: Math.max(offsetHeight - 28, 0), left: 0, right: 0 };
  }, []);
  const opened = useCallback(() => {
    if (!example) logActivity("wrapped_open", year);
    onOpen?.();
  }, [example, onOpen, year]);

  const { stage, index, cards, view, fonts, failed, forward, showWinRate, changeWinRate, edition } = usePack(
    host,
    contents,
    getInsets,
    opened,
  );
  // For later, while nothing moves yet
  useEffect(() => {
    if (example) return;
    void canEncode();
    expectLink();
  }, [example]);

  const done = stage === "done";
  const busy = stage === "tearing" || stage === "turning";
  // The buttons stand beside the card where there is more room than below it
  const side = box.w > box.h && (box.h < 560 || (done && box.w >= 900));

  useEffect(() => {
    const onResize = () => setBox(size());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // The card makes room for the buttons
  useEffect(() => {
    beside.current = side;
    if (!view || !panel.current) return;
    const watch = new ResizeObserver(() => view.setInsets(getInsets()));
    watch.observe(panel.current);
    return () => watch.disconnect();
  }, [view, side, stage, getInsets]);

  useEffect(() => {
    if (done) title.current?.focus({ preventScroll: true });
  }, [done]);

  function onKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.tagName === "INPUT") return;
    // The window itself has the focus at first, so the way through is Enter all along
    const press = (e.key === "Enter" || e.key === " ") && target === e.currentTarget;
    if ((e.key === "ArrowRight" || press) && !busy) forward();
    else if (e.key === "ArrowLeft") view?.prev();
    else return;
    e.preventDefault();
  }

  const last = cards.at(-1);
  const two = cards.filter(isFoil).length > 1;
  const spoken =
    stage === "cards"
      ? `Card ${index + 1} of ${cards.length}. ${describeCard(cards[index])}`
      : stage === "last"
        ? "One card left. It lies face down."
        : done && last
          ? describeCard(last)
          : "";
  const hero = stats.mostPlayedHero?.name.split(",")[0];
  const shareText = `My ${year} in Flesh and Blood${last?.honor ? `: ${finishLine(last.honor)}` : hero ? ` with ${hero}` : ""}`;

  return (
    <RadixDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Content
          aria-describedby={undefined}
          className={`${packFonts} ${css.window}`}
          onKeyDown={onKeyDown}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus({ preventScroll: true });
          }}
        >
          <RadixDialog.Title className="sr-only">Your {year} Wrapped</RadixDialog.Title>
          <div
            ref={setHost}
            aria-hidden="true"
            className={`${css.stage} ${stage === "loading" ? css.away : done ? "" : css.tappable}`}
          />
          <p aria-live="polite" className="sr-only">
            {spoken}
          </p>

          {stage === "loading" && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
              {failed ? (
                <div>
                  <p className={css.title}>The pack didn&apos;t load</p>
                  <p className={css.sub}>Check your connection and open it again.</p>
                </div>
              ) : (
                <PackingText />
              )}
            </div>
          )}

          <div
            ref={panel}
            className={`${css.panel} ${side ? css.beside : ""} ${busy ? css.clear : stage === "loading" ? css.busy : ""}`}
          >
            {done && last ? (
              <div className={`${css.inner} ${css.arrive}`}>
                <h2 ref={title} tabIndex={-1} className={`${css.title} ${example ? "" : css.extra}`}>
                  {example ? "Yours has your own year in it" : last.type}
                </h2>
                {example ? (
                  <>
                    <p className={css.sub}>
                      This one was an example with made-up numbers. Import your GEM history, and your pack is ready.
                      It&apos;s free.
                    </p>
                    <div className={css.row}>
                      <Link
                        href={example.href}
                        onClick={onClose}
                        className={`${plates.plate} ${plates.gold} ${css.main}`}
                      >
                        Get my own pack
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    {last.because && <p className={`${css.sub} ${css.extra}`}>{last.because}</p>}
                    {view && fonts && (
                      <SharePanel
                        view={view}
                        fonts={fonts}
                        year={year}
                        card={last}
                        text={shareText}
                        preview={side && box.h >= 740}
                        edition={edition}
                        showWinRate={showWinRate}
                        onShowWinRate={changeWinRate}
                      />
                    )}
                  </>
                )}
                <div className={css.links}>
                  {!example && (
                    <Link href={`/wrapped?year=${year}`} onClick={onClose} className={plates.link}>
                      See all my numbers
                    </Link>
                  )}
                  <button type="button" onClick={() => view?.seal()} className={plates.link}>
                    Open it again
                  </button>
                </div>
                {hint && <div className={css.hint}>{hint}</div>}
              </div>
            ) : (
              <div className={`${css.inner} ${busy ? css.busy : ""}`}>
                {(stage === "sealed" || stage === "loading") && (
                  <>
                    <h2 className={css.title}>{example ? "An example pack" : `Your ${year} is in here`}</h2>
                    <p className={css.sub}>
                      {example
                        ? "Made-up numbers on real cards."
                        : `${stats.totalMatches.toLocaleString("en-US")} matches in ${cards.length} cards.`}{" "}
                      {two ? "Two of them are cold foils." : "The last one is a cold foil."}
                    </p>
                  </>
                )}
                {stage === "cards" && (
                  <ol aria-hidden="true" className={css.pips}>
                    {cards.map((card, i) => (
                      <li key={card.id} className={i === index ? css.now : i < index ? css.seen : ""} />
                    ))}
                  </ol>
                )}
                {(stage === "last" || stage === "turning") && (
                  <h2 className={css.title}>{two ? "One left. It's the one to share." : "One left. It's the foil."}</h2>
                )}

                <div className={css.row}>
                  {(stage === "cards" || stage === "last") && index > 0 && (
                    <button
                      type="button"
                      onClick={() => view?.prev()}
                      aria-label="Previous card"
                      className={`${plates.plate} ${css.back}`}
                    >
                      <ChevronLeft className="h-6 w-6" strokeWidth={1.5} />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-disabled={busy}
                    onClick={busy ? undefined : forward}
                    className={`${plates.plate} ${css.main} ${stage === "cards" ? "" : plates.gold}`}
                  >
                    {stage === "cards"
                      ? "Next card"
                      : stage === "last" || stage === "turning"
                        ? "Turn it over"
                        : "Tear it open"}
                  </button>
                  {(stage === "cards" || stage === "last") && index > 0 && <span className={css.spacer} />}
                </div>
                {(stage === "sealed" || stage === "loading") && (
                  <button type="button" onClick={onClose} className={plates.link}>
                    Later
                  </button>
                )}
              </div>
            )}
          </div>

          <RadixDialog.Close aria-label="Close" className={css.close}>
            <X className="h-7 w-7" strokeWidth={1.25} />
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
