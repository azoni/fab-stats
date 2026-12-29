// The share pictures of the Meta, format and hero pages. They show the numbers of the
// last build, the same ones as the pages themselves.
import {
  FORMAT_PAGES,
  MIN_RATE_MATCHES,
  RECENT_DAYS,
  communityNumbers,
  heroPageBySlug,
  longDate,
  matchCount,
  matchupRate,
  namedMatchups,
  percent,
  playerCount,
  recentHeroes,
  winRate,
  type HeroMatchup,
} from "../../../src/lib/community-numbers";
import { getHeroPortraitUrl } from "../../../src/lib/heroes";

// satori accepts a VDOM tree (not React elements)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type VNode = any;

export const GOLD = "#c9a84c";
const TEXT = "#e8e4f0";
const SOFT = "#a39cb8";
const GREEN = "#22c55e";
const GOLD_LINE = "linear-gradient(90deg, #c9a84c, #e8c860)";

const box = (style: Record<string, unknown>, ...children: VNode[]): VNode => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});
const text = (children: string, style: Record<string, unknown>): VNode => ({
  type: "span",
  // The font has no Greek letters, and one hero is called α-01
  props: { style, children: children.replace("α", "a") },
});

/** A hero's portrait, made small by the site's image service. The newest heroes have
 *  none yet: they get the first letter of their name. */
async function portrait(name: string, size: number, radius: number): Promise<VNode> {
  const style = { width: size, height: size, borderRadius: radius, border: `2px solid ${GOLD}` };
  const query = new URLSearchParams({ url: getHeroPortraitUrl(name) ?? "", w: String(size * 2), fm: "jpg", q: "80" });
  try {
    const res = await fetch(`https://www.fabstats.net/.netlify/images?${query}`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(String(res.status));
    const src = `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    return { type: "img", props: { src, width: size, height: size, style } };
  } catch {
    return box(
      { ...style, alignItems: "center", justifyContent: "center", background: "#1a1625" },
      text(name[0], { fontSize: size / 2, fontWeight: 700, color: GOLD }),
    );
  }
}

/** Logo and name, on top of all cards. */
export function brandHeader(): VNode {
  return {
    type: "div",
    props: {
      style: { display: "flex", alignItems: "center", marginBottom: 36 },
      children: [
        {
          type: "div",
          props: {
            style: { width: 32, height: 32, marginRight: 12, display: "flex" },
            children: {
              type: "svg",
              props: {
                width: 32,
                height: 32,
                viewBox: "0 0 24 24",
                fill: "none",
                children: [
                  {
                    type: "rect",
                    props: { x: 5, y: 2, width: 14, height: 20, rx: 2, stroke: "#D9A05B", strokeWidth: 2 },
                  },
                  { type: "rect", props: { x: 8, y: 13, width: 2, height: 3, fill: "#E53935" } },
                  { type: "rect", props: { x: 12, y: 10, width: 2, height: 6, fill: "#FBC02D" } },
                  { type: "rect", props: { x: 16, y: 6, width: 2, height: 10, fill: "#1E88E5" } },
                ],
              },
            },
          },
        },
        {
          type: "span",
          props: {
            style: { fontSize: 22, fontWeight: 700, color: "#c9a84c", letterSpacing: "-0.02em" },
            children: "FaB Stats",
          },
        },
      ],
    },
  };
}

/** What these cards share: site name and period on top, address and count at the bottom. */
function numbersCard(o: { note: string; body: VNode[]; path: string; count: string }): VNode {
  return box(
    {
      width: 1200,
      height: 630,
      flexDirection: "column",
      background: "linear-gradient(135deg, #0c0a0e 0%, #161222 100%)",
      fontFamily: "Inter",
    },
    box({ height: 6, background: GOLD_LINE }),
    box(
      { flexDirection: "column", flex: 1, padding: "32px 60px 30px" },
      box({ justifyContent: "space-between" }, brandHeader(), text(o.note, { fontSize: 22, color: SOFT })),
      ...o.body,
      box(
        { justifyContent: "space-between", alignItems: "center", marginTop: "auto" },
        text(`fabstats.net${o.path}`, { fontSize: 24, fontWeight: 700, color: GOLD }),
        text(o.count, { fontSize: 22, color: SOFT }),
      ),
    ),
  );
}

const cardTitle = (title: string) =>
  text(title, {
    fontSize: title.length > 26 ? 48 : 58,
    fontWeight: 700,
    color: TEXT,
    letterSpacing: "-0.02em",
    lineHeight: 1.1,
  });
const recentNote = `Last ${RECENT_DAYS} days, to ${longDate(communityNumbers.asOf)}`;
const recentCount = (format: string) => {
  const { matches, players } = communityNumbers.recent[format];
  return `${matchCount(matches)} by ${playerCount(players)}`;
};

/** The Meta page: the most played heroes of each format with a page of its own. */
export async function renderMeta(): Promise<VNode> {
  const columns = await Promise.all(
    FORMAT_PAGES.map(async ({ format }) =>
      box(
        { flexDirection: "column", flex: 1 },
        text(format, { fontSize: 26, fontWeight: 700, color: GOLD, marginBottom: 14 }),
        ...(await Promise.all(
          recentHeroes(format)
            .slice(0, 4)
            .map(async ({ name, tally }) =>
              box(
                { alignItems: "center", height: 70 },
                await portrait(name, 56, 28),
                text(name, { fontSize: 22, color: TEXT, marginLeft: 16, flex: 1 }),
                text(percent(tally.share), { fontSize: 28, fontWeight: 700, color: TEXT }),
              ),
            ),
        )),
      ),
    ),
  );
  return numbersCard({
    note: recentNote,
    body: [cardTitle("Flesh and Blood meta"), box({ marginTop: 24, gap: 56 }, ...columns)],
    path: "/meta",
    count: recentCount("all"),
  });
}

/** One format: the most played heroes with their share and win rate. */
export async function renderFormat(slug: string): Promise<VNode | null> {
  const format = FORMAT_PAGES.find((f) => f.slug === slug)?.format;
  if (!format) return null;
  const heroes = recentHeroes(format).slice(0, 5);
  const average = communityNumbers.recent[format].winRate;
  const head = { fontSize: 18, fontWeight: 700, color: SOFT, letterSpacing: "0.08em" };
  const rows = await Promise.all(
    heroes.map(async ({ name, tally }) =>
      box(
        { alignItems: "center", height: 64 },
        await portrait(name, 52, 26),
        text(name, { fontSize: 26, color: TEXT, marginLeft: 18, flex: 1 }),
        box(
          { width: 250 },
          box({
            width: (tally.share / heroes[0].tally.share) * 250,
            height: 18,
            borderRadius: 9,
            background: GOLD_LINE,
          }),
        ),
        text(percent(tally.share), {
          width: 130,
          fontSize: 28,
          fontWeight: 700,
          color: TEXT,
          justifyContent: "flex-end",
        }),
        text(percent(winRate(tally)), {
          width: 160,
          fontSize: 28,
          fontWeight: 700,
          color: winRate(tally) >= average ? GREEN : TEXT,
          justifyContent: "flex-end",
        }),
      ),
    ),
  );
  return numbersCard({
    note: recentNote,
    body: [
      cardTitle(`${format} meta`),
      box(
        { marginTop: 18, marginBottom: 4 },
        text("HERO", { ...head, flex: 1 }),
        text("SHARE", { ...head, width: 130, justifyContent: "flex-end" }),
        text("WIN RATE", { ...head, width: 160, justifyContent: "flex-end" }),
      ),
      ...rows,
    ],
    path: `/meta/${slug}`,
    count: recentCount(format),
  });
}

/** One hero: win rate, matches, best and hardest matchup (or top finishes, without enough matches). */
export async function renderHero(slug: string): Promise<VNode | null> {
  const page = heroPageBySlug(slug);
  if (!page) return null;
  const { hero, numbers } = page;
  const all = numbers?.allTime.all;
  const named = numbers && namedMatchups(numbers);
  const stat = (label: string, value: string, note: string, color = TEXT) =>
    box(
      {
        flexDirection: "column",
        flex: 1,
        height: 216,
        padding: "24px 20px",
        background: "#1a1625",
        border: "1px solid #2a2435",
        borderRadius: 16,
      },
      text(label, { fontSize: 17, fontWeight: 700, color: SOFT, letterSpacing: "0.06em" }),
      text(value, { fontSize: value.length > 9 ? 25 : 46, fontWeight: 700, color, lineHeight: 1.15, marginTop: 14 }),
      text(note, { fontSize: 20, color: SOFT, marginTop: "auto" }),
    );
  const against = (label: string, m: HeroMatchup, color: string) =>
    stat(label, m[0], `${percent(matchupRate(m))} won`, color);
  return numbersCard({
    note: `As of ${longDate(communityNumbers.asOf)}`,
    body: [
      box(
        { alignItems: "center", marginBottom: 34 },
        await portrait(hero.name, 150, 20),
        box(
          { flexDirection: "column", marginLeft: 30, flex: 1 },
          text([...hero.talents, ...hero.classes].join(" ").toUpperCase(), {
            fontSize: 20,
            fontWeight: 700,
            color: GOLD,
            letterSpacing: "0.12em",
            marginBottom: 8,
          }),
          cardTitle(hero.name),
        ),
      ),
      box(
        { gap: 18 },
        stat("WIN RATE", all && all.matches >= MIN_RATE_MATCHES ? percent(winRate(all)) : "–", "all formats", GOLD),
        stat("MATCHES", (all?.matches ?? 0).toLocaleString("en-US"), playerCount(all?.players ?? 0)),
        ...(named
          ? [against("BEST MATCHUP", named.best, GREEN), against("HARDEST MATCHUP", named.hardest, TEXT)]
          : [
              stat("TOP 8S", (numbers?.top8s ?? 0).toLocaleString("en-US"), "logged by players"),
              stat("EVENT WINS", (numbers?.eventWins ?? 0).toLocaleString("en-US"), "logged by players"),
            ]),
      ),
    ],
    path: `/heroes/${slug}`,
    count: named ? `Matchups: ${named.format}` : "Flesh and Blood hero stats",
  });
}
