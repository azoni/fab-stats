import { MIN_WRAPPED_MATCHES } from "@/lib/wrapped";

/** What visitors ask before they sign up. In the HTML, for search engines and AI assistants as well. */
export function Questions({
  players,
  season,
}: {
  /** How many were counted for the rarities */
  players: number;
  season: string | null;
}) {
  const year = season ?? "year";
  const questions = [
    {
      ask: `When does my ${season ? `${season} ` : ""}pack come?`,
      answer: `As soon as ${MIN_WRAPPED_MATCHES} of your matches from the year are here. In December and January it opens by itself on your next visit to the home page, and on fabstats.net/wrapped it stays for good. Every import adds to it.`,
    },
    {
      ask: "Where do the numbers come from?",
      answer:
        "From your own match history in GEM, the event software of Flesh and Blood. You import it once with a browser extension or a bookmark, and nobody has to type in a match.",
    },
    {
      ask: "What makes a card Majestic or Legendary?",
      answer: `Real numbers. Your year is compared with the ${season ?? "year"} of more than ${(Math.floor(players / 100) * 100).toLocaleString("en-US")} players on FaB Stats: ahead of half of them is Super Rare, of 75% Majestic, of 90% Legendary, and of 98% Fabled.${season ? " Everybody who imports is counted within minutes, so a rarity can still change." : ""}`,
    },
    {
      ask: "Who sees my cards?",
      answer:
        "Only you. The foil gets a link of its own, and whoever you send it to sees that one card. It names neither opponents nor stores, and you decide whether it shows your win rate. You can take your links down again.",
    },
  ];
  return (
    <section
      aria-label={`Questions about the pack of your ${year}`}
      className="mt-8 grid gap-x-10 gap-y-6 px-1 sm:grid-cols-2 sm:px-2"
    >
      {questions.map(({ ask, answer }) => (
        <div key={ask}>
          <h2 className="text-lg font-bold leading-snug text-fab-text">{ask}</h2>
          <p className="mt-1.5 text-sm leading-6 text-fab-muted">{answer}</p>
        </div>
      ))}
    </section>
  );
}
