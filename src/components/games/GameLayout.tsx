import type { ReactNode } from "react";
import Link from "next/link";
import { GameDay } from "@/components/games/GameDay";
import { PageWithText } from "@/components/layout/PageWithText";
import { GAMES } from "@/lib/games";

/** What each game is and how it's played, for people who look for one. */
const TEXT: Record<string, string> = {
  fabdoku:
    "FaBdoku is a daily grid puzzle for the Flesh and Blood trading card game. Fill a 3x3 grid with heroes that fit both their row and their column, for example a class and a talent. You have 12 guesses for the 9 cells, and each hero can be used once. A second puzzle every day asks for cards instead of heroes.",
  crossword:
    "A daily crossword about Flesh and Blood: its heroes, keywords, sets and lore. Check your letters or reveal a word when you get stuck.",
  heroguesser:
    "Guess the Flesh and Blood hero of the day in 6 tries. After each guess you see what it has in common with the answer: class, talent, age, life, intellect, formats and the year of its first printing. Yellow means close: one of several classes, talents or formats is right, life is off by up to 5, or intellect or year by 1. An arrow shows whether the answer's number is higher or lower.",
  matchupmania:
    "Two Flesh and Blood heroes, ten rounds: pick the one with the higher win rate in the matches that FaB Stats players logged. The first round is the clearest, the last one the closest. Seven right answers win.",
  connections: "Sixteen Flesh and Blood words belong to four hidden groups of four. The fourth mistake ends the game.",
  timeline:
    "Put five moments of Flesh and Blood history, such as set releases, new heroes and tournaments, in the right order. You have three lives.",
  trivia: "Five Flesh and Blood questions a day about the game's lore, mechanics, cards, history and tournaments.",
  shadowstrike:
    "A memory game with Flesh and Blood cards: turn the cards over and find the 8 pairs in a 4x4 grid of ninja cards.",
};

/** For the layout.tsx of a game: the game with the day it's played for, and a text about it that's in the HTML. */
export function GameLayout({ slug, children }: { slug: string; children: ReactNode }) {
  const { label, href } = GAMES.find((g) => g.slug === slug)!;
  // FaBdoku's page has two games
  const slugs = GAMES.filter((g) => g.href.split("?")[0] === href).map((g) => g.slug);
  return (
    <PageWithText page={<GameDay slugs={slugs}>{children}</GameDay>} title={`About ${label}`}>
      <p>{TEXT[slug]}</p>
      <p>
        There is a new puzzle every day at midnight UTC, the same one for everybody. It&apos;s free, and you don&apos;t
        need an account.{" "}
        <Link href="/games" className="font-semibold text-fab-gold transition-colors hover:text-fab-gold-light">
          All daily games
        </Link>
      </p>
    </PageWithText>
  );
}
