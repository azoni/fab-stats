// The tables of the pages made from community-numbers.ts. No "use client": they are
// part of the finished HTML and send no code to the browser.
import type { ReactNode } from "react";
import Link from "next/link";
import { HeroImg } from "@/components/heroes/HeroImg";
import { Card } from "@/components/ui/Card";
import {
  MIN_RATE_MATCHES,
  matchupRate,
  matchupTotal,
  percent,
  winRate,
  type HeroMatchup,
  type HeroTally,
} from "@/lib/community-numbers";
import { getHeroByName, heroHref, isLivingLegendHero } from "@/lib/heroes";

const NUMBER = "px-2 py-2 text-right tabular-nums sm:px-3";
export const LINK = "font-semibold text-fab-gold transition-colors hover:text-fab-gold-light";

/** A card with a heading, and an optional note beside it. */
export function Panel({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-fab-border/60 bg-fab-bg/50 px-3 py-2.5">
        <h2 className="text-sm font-bold text-fab-text">{title}</h2>
        {note && <p className="text-[11px] text-fab-muted">{note}</p>}
      </div>
      {children}
    </Card>
  );
}

interface Column {
  label: string;
  /** Left out on phones. */
  wide?: boolean;
}

function Table({ first, columns, children }: { first: string; columns: Column[]; children: ReactNode }) {
  return (
    <table className="w-full text-sm">
      <thead className="bg-fab-bg/30 text-[10px] uppercase tracking-[0.1em] text-fab-muted">
        <tr>
          <th scope="col" className="px-3 py-2 text-left font-semibold">
            {first}
          </th>
          {columns.map((c) => (
            <th
              key={c.label}
              scope="col"
              className={`px-2 py-2 text-right font-semibold sm:px-3 ${c.wide ? "hidden sm:table-cell" : ""}`}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <tr className="border-t border-fab-border/40 transition-colors hover:bg-fab-surface-hover/40">{children}</tr>
);

function HeroCell({ name }: { name: string }) {
  const hero = getHeroByName(name);
  const note = [hero?.classes.join(" / "), hero && !hero.young && isLivingLegendHero(name) && "Living Legend"];
  return (
    <th scope="row" className="px-3 py-2 text-left font-normal">
      <Link href={heroHref(name) ?? "/heroes"} prefetch={false} className="group/h flex items-center gap-2.5">
        <HeroImg name={name} size="md" />
        <span className="min-w-0">
          <span className="block font-semibold leading-snug text-fab-text group-hover/h:text-fab-gold">{name}</span>
          <span className="block text-[11px] text-fab-muted">{note.filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
    </th>
  );
}

/** A win rate over enough matches, or a dash. */
const Rate = ({ tally }: { tally?: HeroTally }) => (
  <td className={`${NUMBER} font-bold text-fab-text`}>
    {tally && tally.matches >= MIN_RATE_MATCHES ? percent(winRate(tally)) : "–"}
  </td>
);

const n = (value: number | undefined) => (value ?? 0).toLocaleString("en-US");

/** Heroes with their numbers of all time, and how much they were played lately. */
export function HeroTable({ rows }: { rows: { name: string; all?: HeroTally; recent?: HeroTally }[] }) {
  return (
    <Table
      first="Hero"
      columns={[
        { label: "Matches" },
        { label: "Players", wide: true },
        { label: "Last 90 days", wide: true },
        { label: "Win rate" },
      ]}
    >
      {rows.map((r) => (
        <Row key={r.name}>
          <HeroCell name={r.name} />
          <td className={`${NUMBER} text-fab-text`}>{n(r.all?.matches)}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{n(r.all?.players)}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{n(r.recent?.matches)}</td>
          <Rate tally={r.all} />
        </Row>
      ))}
    </Table>
  );
}

/** Heroes by their share of a format. */
export function ShareTable({ rows }: { rows: { name: string; tally: HeroTally }[] }) {
  return (
    <Table
      first="Hero"
      columns={[
        { label: "Share" },
        { label: "Matches", wide: true },
        { label: "Players", wide: true },
        { label: "Win rate" },
      ]}
    >
      {rows.map(({ name, tally }) => (
        <Row key={name}>
          <HeroCell name={name} />
          <td className={`${NUMBER} text-fab-text`}>{percent(tally.share)}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{n(tally.matches)}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{n(tally.players)}</td>
          <Rate tally={tally} />
        </Row>
      ))}
    </Table>
  );
}

/** One hero's numbers per format, beside the average of all heroes there. */
export function FormatTable({
  rows,
  averages,
}: {
  rows: [string, HeroTally][];
  averages: Record<string, { winRate: number }>;
}) {
  return (
    <Table
      first="Format"
      columns={[{ label: "Matches" }, { label: "Players", wide: true }, { label: "Win rate" }, { label: "Average" }]}
    >
      {rows.map(([format, tally]) => (
        <Row key={format}>
          <th scope="row" className="px-3 py-2 text-left font-semibold text-fab-text">
            {format}
          </th>
          <td className={`${NUMBER} text-fab-text`}>{n(tally.matches)}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{n(tally.players)}</td>
          <Rate tally={tally} />
          <td className={`${NUMBER} text-fab-muted`}>{averages[format] ? percent(averages[format].winRate) : "–"}</td>
        </Row>
      ))}
    </Table>
  );
}

const rateColor = (rate: number) => (rate >= 55 ? "text-fab-win" : rate < 45 ? "text-fab-loss" : "text-fab-text");
const record = ([, wins, losses, draws]: HeroMatchup) => `${wins}–${losses}${draws ? `–${draws}` : ""}`;

/** What a hero won against each opponent, best first. */
export function MatchupTable({ matchups }: { matchups: HeroMatchup[] }) {
  return (
    <Table first="Against" columns={[{ label: "Matches" }, { label: "Record", wide: true }, { label: "Win rate" }]}>
      {matchups.map((m) => (
        <Row key={m[0]}>
          <HeroCell name={m[0]} />
          <td className={`${NUMBER} text-fab-text`}>{n(matchupTotal(m))}</td>
          <td className={`${NUMBER} hidden text-fab-muted sm:table-cell`}>{record(m)}</td>
          <td className={`${NUMBER} font-bold ${rateColor(matchupRate(m))}`}>{percent(matchupRate(m))}</td>
        </Row>
      ))}
    </Table>
  );
}

/** Pairs of heroes, seen from the one that wins more. */
export function PairTable({ pairs }: { pairs: { hero: string; matchup: HeroMatchup }[] }) {
  return (
    <Table first="Matchup" columns={[{ label: "Matches" }, { label: "First wins" }]}>
      {pairs.map(({ hero, matchup }) => (
        <Row key={`${hero}|${matchup[0]}`}>
          <th scope="row" className="px-3 py-2 text-left font-normal text-fab-muted">
            <Link
              href={heroHref(hero) ?? "/heroes"}
              prefetch={false}
              className="font-semibold text-fab-text hover:text-fab-gold"
            >
              {hero}
            </Link>{" "}
            vs{" "}
            <Link
              href={heroHref(matchup[0]) ?? "/heroes"}
              prefetch={false}
              className="font-semibold text-fab-text hover:text-fab-gold"
            >
              {matchup[0]}
            </Link>
          </th>
          <td className={`${NUMBER} text-fab-text`}>{n(matchupTotal(matchup))}</td>
          <td className={`${NUMBER} font-bold ${rateColor(matchupRate(matchup))}`}>{percent(matchupRate(matchup))}</td>
        </Row>
      ))}
    </Table>
  );
}

/** What the numbers count, for everybody who wants to compare or quote them. */
export function CountingNote() {
  return (
    <Panel title="How these numbers are counted">
      <div className="space-y-2 px-3 py-3 text-sm leading-6 text-fab-muted">
        <p>
          Players import their matches from GEM, the official tournament system, or add them by hand. The numbers per
          hero come from players with a public profile, matchups from everybody who logs both heroes. Only totals are
          shown, never who played. These are not official tournament statistics.
        </p>
        <p>
          <strong className="font-semibold text-fab-text">Win rate</strong> is wins divided by all matches, draws
          included, without byes. People who keep track of their matches win more than half of them, so compare a hero
          with the average of all heroes, not with 50%.
        </p>
        <p>
          <strong className="font-semibold text-fab-text">Matchups</strong> count for both sides, so 50% is even. Below
          about 50 matches a matchup is a hint, not a result.
        </p>
      </div>
    </Panel>
  );
}
