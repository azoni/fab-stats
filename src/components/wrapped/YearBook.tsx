"use client";
import type { CSSProperties, ReactNode } from "react";
import { HeroImg } from "@/components/heroes/HeroImg";
import { finishLine, recordOf, type BigFinish } from "@/lib/big-finishes";
import { eventColor } from "@/lib/event-borders";
import type { WrappedStats } from "@/lib/wrapped";
import { MONTHS, count, span } from "@/lib/wrapped-cards";
import theCase from "./case.module.css";
import css from "./year-book.module.css";

const MOST_HEROES = 6;

const percent = (rate: number) => `${Math.round(rate)}%`;
const vars = (values: Record<`--${string}`, number>) => values as CSSProperties;

/** Like the lines in italics on a card */
function Flavor({ children }: { children: ReactNode }) {
  return <p className={`${theCase.text} italic`}>{children}</p>;
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className={`${theCase.title} text-[1.6rem]`}>{children}</h2>;
}

/** The year in one line, and how large it was */
export function YearRecord({ stats }: { stats: WrappedStats }) {
  const { wins, losses, draws, winRate } = stats.record;
  const parts = [
    { kind: css.win, n: wins, text: count(wins, "win") },
    { kind: css.loss, n: losses, text: count(losses, "loss", "losses") },
    { kind: css.draw, n: draws, text: count(draws, "draw") },
  ].filter((part) => part.n > 0);
  const numbers: [value: number, label: string][] = [
    [stats.totalMatches, "Match"],
    [stats.totalEvents, "Event"],
    [stats.opponents, "Opponent"],
    [stats.stores, "Store"],
  ];
  return (
    <div className={css.record}>
      <p className={css.result}>
        {parts.map((part) => (
          <span key={part.kind} className={part.kind}>
            {part.text}
          </span>
        ))}
      </p>
      <div aria-hidden="true" className={css.bar}>
        {parts.map((part) => (
          <span key={part.kind} className={part.kind} style={vars({ "--part": part.n })} />
        ))}
      </div>
      <p className={theCase.text}>
        {winRate.toFixed(1)}% won.{" "}
        <em>
          {winRate >= 60
            ? "Dominant. Absolutely dominant."
            : winRate >= 50
              ? "Above the line. Solid year."
              : winRate >= 40
                ? "Room to grow. The grind continues."
                : "A year of learning. Every loss is a lesson."}
        </em>
      </p>
      <ul className={css.numbers}>
        {numbers
          .filter(([value]) => value > 0)
          .map(([value, label]) => (
            <li key={label}>
              <span className={theCase.number}>{value.toLocaleString("en-US")}</span>{" "}
              {value === 1 ? label : label === "Match" ? "Matches" : `${label}s`}
            </li>
          ))}
      </ul>
    </div>
  );
}

interface Row {
  name: string;
  matches: number;
  winRate: number;
}

function Rows({ title, rows, heroes, more }: { title: string; rows: Row[]; heroes?: boolean; more?: string }) {
  if (rows.length === 0) return null;
  const most = Math.max(...rows.map((r) => r.matches));
  return (
    <section className={css.part}>
      <div className={css.head}>
        <Title>{title}</Title>
        <span aria-hidden="true">Matches</span>
        <span aria-hidden="true">Won</span>
      </div>
      <ul>
        {rows.map(({ name, matches, winRate }) => (
          <li key={name} className={css.row} style={vars({ "--length": matches / most, "--share": winRate / 100 })}>
            <span className={css.name}>
              {heroes && <HeroImg name={name} size="md" />}
              {name}
            </span>
            <span className={css.amount}>
              {matches.toLocaleString("en-US")}
              <span className="sr-only"> matches,</span>
            </span>
            <span className={`${css.amount} ${css.dim}`}>
              {percent(winRate)}
              <span className="sr-only"> won</span>
            </span>
          </li>
        ))}
      </ul>
      {more && <p className={`${css.dim} mt-3 italic`}>{more}</p>}
    </section>
  );
}

function Months({ months, best }: { months: WrappedStats["monthlyData"]; best: WrappedStats["bestMonth"] }) {
  const most = Math.max(...months.map((m) => m.matches));
  return (
    <section className={css.part}>
      <Title>Month by month</Title>
      <p className={`${theCase.text} mt-1`}>
        {best &&
          `${MONTHS[months.findIndex((m) => m.month === best.month)]} was your best: ${percent(best.winRate)} of ${count(best.matches, "match", "matches")} won. `}
        Gold is what you won.
      </p>
      <ol className={css.months}>
        {months.map((m, i) => (
          <li
            key={m.month}
            className={css.month}
            style={vars({ "--length": m.matches / most, "--share": m.winRate / 100 })}
          >
            <span className="sr-only">
              {MONTHS[i]}: {count(m.matches, "match", "matches")}, {m.wins} won
            </span>
            <span aria-hidden="true" className={css.amount}>
              {m.matches || ""}
            </span>
            <span aria-hidden="true" className={css.pillar} />
            <span aria-hidden="true">{m.month}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Cuts({ top8, top4, finals, titles }: WrappedStats["playoffAppearances"]) {
  if (top8 === 0) return null;
  const reached = [
    [top8, top8 === 1 ? "Top 8" : "Top 8s"],
    [top4, top4 === 1 ? "Top 4" : "Top 4s"],
    [finals, finals === 1 ? "Final" : "Finals"],
    [titles, titles === 1 ? "Win" : "Wins"],
  ] as const;
  return (
    <section className={css.cuts}>
      <div>
        <Title>You made the cut</Title>
        <Flavor>{finals > 0 ? "Championship material." : "Contender status unlocked."}</Flavor>
      </div>
      <ul>
        {reached
          .filter(([n]) => n > 0)
          .map(([n, label]) => (
            <li key={label} className={css.dim}>
              <span className={css.figure}>{n}</span> {label}
            </li>
          ))}
      </ul>
    </section>
  );
}

/** The results at large events, each in the color of its kind of event */
function BigResults({ results }: { results: BigFinish[] }) {
  if (results.length === 0) return null;
  return (
    <section className={css.results}>
      <Title>{results.length === 1 ? "Your big result" : "Your big results"}</Title>
      <ul>
        {results.map((finish) => (
          <li key={`${finish.eventName} ${finish.date}`} style={{ "--event": eventColor(finish.eventType) } as CSSProperties}>
            <span className={css.what}>{finishLine(finish)}</span>
            <span className={css.dim}>
              {recordOf(finish)}
              {finish.hero && ` with ${finish.hero.split(",")[0]}`}, {span(finish.date, finish.date)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Moment({ figure, title, text, flavor }: { figure: string; title: string; text: string; flavor: string }) {
  return (
    <section className={css.moment}>
      <p className={css.figure}>{figure}</p>
      <div>
        <Title>{title}</Title>
        <p className={`${theCase.text} mt-1`}>{text}</p>
        <Flavor>{flavor}</Flavor>
      </div>
    </section>
  );
}

const score = ({ matches, wins, losses }: { matches: number; wins: number; losses: number }) =>
  [wins, losses, matches - wins - losses].filter((n, i) => i < 2 || n > 0).join("–");

/** The numbers of a year that the cards leave out. Only the player sees them. */
export function YearLedger({ stats }: { stats: WrappedStats }) {
  const { bestHero, rival, nemesis, homeVenue, longestWinStreak, winStreakDates, longestLossStreak } = stats;
  const others = stats.heroes.length - MOST_HEROES;
  return (
    <>
      <div className={css.ledger}>
        <div className={css.column}>
          <Months months={stats.monthlyData} best={stats.bestMonth} />
          <Rows
            heroes
            title={stats.heroes.length === 1 ? "Your hero" : "Your heroes"}
            rows={stats.heroes
              .slice(0, MOST_HEROES)
              .map(({ name, matches, wins }) => ({ name, matches, winRate: (wins / matches) * 100 }))}
            more={others > 0 ? `And ${count(others, "more hero", "more heroes")}.` : undefined}
          />
        </div>
        <div className={css.column}>
          <Rows
            title="Your events"
            rows={stats.eventTypeBreakdown.map(({ type, count, winRate }) => ({ name: type, matches: count, winRate }))}
          />
          <Rows
            title="Your formats"
            rows={stats.formatBreakdown.map(({ name, count, winRate }) => ({ name, matches: count, winRate }))}
          />
        </div>
      </div>

      <BigResults results={stats.bigFinishes} />
      <Cuts {...stats.playoffAppearances} />

      <div className={css.moments}>
        {longestWinStreak > 0 && winStreakDates && (
          <Moment
            figure={String(longestWinStreak)}
            title="On fire"
            text={`${longestWinStreak === 1 ? "win" : "wins"} in a row, ${span(winStreakDates.from, winStreakDates.to)}.`}
            flavor={
              longestWinStreak >= 10
                ? "Unstoppable. The table was yours."
                : longestWinStreak >= 5
                  ? "A hot streak to remember."
                  : "Every win streak starts with one."
            }
          />
        )}
        {longestLossStreak > 0 && (
          <Moment
            figure={String(longestLossStreak)}
            title="Rock bottom"
            text={`${longestLossStreak === 1 ? "loss" : "losses"} in a row.`}
            flavor={
              longestLossStreak >= 8
                ? "Pain builds character. You came back stronger."
                : longestLossStreak >= 4
                  ? "Dark times. But you survived."
                  : "Barely a scratch."
            }
          />
        )}
        {bestHero && bestHero.name !== stats.mostPlayedHero?.name && (
          <Moment
            figure={percent(bestHero.winRate)}
            title="The ace"
            text={`won with ${bestHero.name}, in ${bestHero.matches} matches.`}
            flavor="Your best win rate with a hero, from 5 matches on."
          />
        )}
        {rival && (
          <Moment
            figure={score(rival)}
            title="The rival"
            text={`against ${rival.name}.`}
            flavor="Nobody sat across from you more often."
          />
        )}
        {nemesis && nemesis.name !== rival?.name && (
          <Moment
            figure={score(nemesis)}
            title="The nemesis"
            text={`against ${nemesis.name}.`}
            flavor="Your toughest opponent. There's always next year."
          />
        )}
        {homeVenue && (
          <Moment
            figure={homeVenue.matches.toLocaleString("en-US")}
            title="Home turf"
            text={`${homeVenue.matches === 1 ? "match" : "matches"} at ${homeVenue.name}, ${percent(homeVenue.winRate)} won.`}
            flavor="Your most visited venue."
          />
        )}
      </div>
    </>
  );
}
