import type { Metadata } from "next";
import { SparklesIcon } from "@/components/icons/NavIcons";

export const metadata: Metadata = {
  title: "Changelog",
  description: "What's new on FaB Stats: new features, improvements, and fixes, month by month.",
};

type ChangeType = "new" | "improved" | "fixed";

interface Change {
  type: ChangeType;
  text: string;
}

interface Entry {
  date: string;
  id: string;
  changes: Change[];
}

const badgeStyles: Record<ChangeType, { bg: string; dot: string }> = {
  new: { bg: "bg-fab-win/15 text-fab-win", dot: "bg-fab-win" },
  improved: { bg: "bg-fab-gold/15 text-fab-gold", dot: "bg-fab-gold" },
  fixed: { bg: "bg-fab-loss/15 text-fab-loss", dot: "bg-fab-loss" },
};

const badgeLabels: Record<ChangeType, string> = {
  new: "New",
  improved: "Improved",
  fixed: "Fixed",
};

const changelog: Entry[] = [
  {
    date: "January 2027",
    id: "january-2027",
    changes: [
      { type: "improved", text: "The daily games lead from one to the next. After each one you see how many you've done today, which one is next, and how many days in a row you've played. The streak counts without an account, too." },
      { type: "new", text: "When a daily game is over, you see what would have been right: the answers in Trivia, all events in Timeline, all ten win rates in Matchup Mania. In FaBdoku, tap a cell to see every hero or card that fits there." },
      { type: "fixed", text: "The crossword brings its own letter keys on phones, and the clue stays in view while you type. Many Android keyboards used to lose the letters." },
      { type: "fixed", text: "Connections, Trivia, Timeline, Hero Guesser, and the crossword used to bring back old puzzles after a few days. From January 5 on, none comes back before all the others have had their turn." },
      { type: "improved", text: "Hero Guesser shows full names on phones, an arrow when the answer's number is higher or lower, and a new clue: the year a hero was first printed." },
      { type: "improved", text: "Matchup Mania gives everybody the same ten rounds, starts right away, and gets closer with every round." },
      { type: "fixed", text: "A puzzle you are in the middle of stays when the new ones come up at midnight UTC." },
      { type: "improved", text: "FaBdoku's list of heroes opens much faster, above all on phones. It used to load 12 MB of pictures." },
      { type: "new", text: "New here? Type in your GEM ID on the import page and see how many of your matches are on FaB Stats already, because your opponents brought them in." },
      { type: "new", text: "The home page tells you when your list is out of date: how many events you've played since your last import, as far as your opponents have imported them." },
      { type: "improved", text: "Your first import starts with one clear step that fits your device: the extension on a computer, a bookmark on a phone or tablet. It used to start with four closed boxes." },
      { type: "improved", text: "On a phone, the bookmarklet page shows only the steps for your own phone and browser." },
      { type: "improved", text: "Buttons that say \"Sign Up\" open the form for a new account. They used to open the one for signing in." },
      { type: "improved", text: "If you add the browser extension while FaB Stats is open, the page notices it when you come back. You don't have to load it again." },
    ],
  },
  {
    date: "Late December 2026",
    id: "late-december-2026",
    changes: [
      { type: "new", text: "New matches can come in by themselves. With version 2.6 of the browser extension, FaB Stats looks at your GEM history when you open it, adds what's new, and shows you your results. Turn it on once on the home page. It uses your own sign-in at GEM, and your password stays there. When GEM has signed you out, FaB Stats says so, and what you missed comes in after you sign in there again." },
      { type: "new", text: "With that version, the import page gets your matches from GEM with one click, without a detour over the GEM website." },
      { type: "fixed", text: "A button you press while a page is still loading isn't lost any more. On phones, the first second or two after opening a page used to swallow it." },
      { type: "fixed", text: "When you add an opponent's hero to an event, the list of heroes opens right away. You had to clear \"Unknown\" first." },
      { type: "fixed", text: "The weekly and monthly rankings list everybody who played in that time. They used to show only players who had opened FaB Stats that day." },
      { type: "improved", text: "The Activity page tells you how many matches were added to FaB Stats this week." },
      { type: "fixed", text: "The Activity page fits on phones. It used to slide sideways when a recent top 8 came from an event with a long name." },
      { type: "new", text: "Your 2026 Wrapped is a booster pack. Tear it open on the home page: up to nine cards about your year, as rare as your numbers are among all players, and a cold foil to share. The foil names none of your opponents, and you decide whether it shows your win rate." },
      { type: "new", text: "Your foil has a link of its own. Post it on Discord, X, Reddit, Facebook, or in a chat, and your foil shows up there by itself. Whoever opens the link can tilt it in the light. A picture and a video are still there if you like them better, and you can take your links down again." },
      { type: "improved", text: "A shared foil is there much sooner on phones. Whoever opened your link used to look at grey boxes for a few seconds." },
      { type: "new", text: "Your biggest result of the year gets a cold foil and a celebration in the pack, and a gold line on the foil you share. The bigger the event, the bigger it gets: from a win at a ProQuest to a Calling, the Pro Tour, and Worlds. A Day 2 counts, too. After an import you see your result the same way, with a card to share." },
      { type: "new", text: "The cards in a pack compare you with all players who imported their 2026, and every new import counts within minutes. So a card can still become rarer, or less rare." },
      { type: "fixed", text: "On iPhones and in Safari, the pictures of share cards have their background painting again. On small phones, the share button of your results no longer hides below the card." },
      { type: "fixed", text: "A profile, group, or tier list that you share with your phone's own share button opens for others as well. The link could lead them to the home page." },
      { type: "fixed", text: "You can choose emblems and badges for your profile on phones again. Their window used to open behind the panel, where nobody could see it." },
      { type: "new", text: "Your first import is done in one step: everything is saved right away, and heroes that GEM doesn't know can wait. Pick a hero and tick all the events where you played it, right after the import or any time with \"Set heroes\" on the Events page." },
      { type: "improved", text: "The bookmarklet reads your whole GEM history with one tap, on phones too, and brings along events that are still running. It used to read one page at a time. If you have it already, there's nothing to set up again." },
      { type: "fixed", text: "You can drag the bookmarklet to your bookmarks bar again. The bookmark you got that way did nothing." },
      { type: "fixed", text: "Events you import while they are still running end up on the right day. If one of yours is a day off, your next import corrects it." },
      { type: "new", text: "Every hero has a page with its win rate, formats, last 90 days, and matchups. You find them under Meta, Heroes. Classic Constructed and Silver Age have their own meta page as well." },
      { type: "new", text: "The Matches page can filter by opponent, event, and dates, next to hero, format, event type, and venue. The page address remembers your choice, so the Back button, a reload, or a bookmark brings the same list back." },
      { type: "improved", text: "Searching your matches finds words in any order, across players, GEM IDs, heroes, events, and venues." },
      { type: "improved", text: "On phones, your lists start near the top of the screen: the filters of Events, Matches, and Opponents fold behind one button, and all tabs fit into one row. Import stands at the top of every page." },
      { type: "improved", text: "Your numbers are there in less than half the time when you come back, most of all on phones. If your matches can't be loaded, every page says so instead of showing none." },
      { type: "improved", text: "Player pages name the player and their main numbers at once, and the rest follows sooner. On phones they start with the numbers instead of the filters, and they no longer slide sideways." },
      { type: "improved", text: "Trends shows your draws and splits the chart over time into wins, draws, and losses. On phones, its filters no longer hide behind the header." },
      { type: "improved", text: "Tournament Stats works without an account: guests see the numbers of the matches they imported." },
      { type: "fixed", text: "You can type a date in the Matchup Matrix filters. The field used to empty itself after the first digit of the year." },
      { type: "fixed", text: "Matches, Events, and Opponents fit on phones if a store has a very long name, and lists that open over a page are no longer see-through." },
      { type: "fixed", text: "Importing again fills in what older matches were missing: heroes, stores, and playoff rounds. Matches you corrected or renamed no longer come in twice, and the import page marks the events you already have." },
      { type: "fixed", text: "New matches show on your dashboard right after an import. It used to take a reload. On a bad connection, an import stops instead of adding matches twice." },
      { type: "fixed", text: "Event cards, brackets, and share images show how far you really got. Many of them called every finish a Top 8. Win streaks can change a little, because two events on the same day no longer get mixed up." },
      { type: "new", text: "Tournament Stats has a Day 2 section, and majors you imported long ago show their Day 2 as well." },
      { type: "fixed", text: "Road to Nationals counts as Road to Nationals and a qualifier as a qualifier, however the store spelled it. Some of them were filed under Nationals or Worlds." },
      { type: "new", text: "You can add or correct the venue of an event, and the opponent's name on matches you logged by hand. The form suggests players you've met before." },
      { type: "improved", text: "Opponents who renamed themselves count as one person, and you still find them under the old name." },
      { type: "improved", text: "Visitors of your profile see an opponent's name only if that player turned on \"Show Name on Opponent Profiles\". Pinned rivalries and matches follow the same setting." },
      { type: "fixed", text: "A change in your privacy settings takes effect everywhere: search, rankings, the Players page, store pages, and the activity feed. Profiles shared with friends open for friends." },
      { type: "improved", text: "Deleting your account removes everything that belongs to it, from your ranking to your game results. Clearing all your matches takes you off the rankings." },
      { type: "improved", text: "The store list only holds stores. Prizes, time slots, and event titles are gone from it, and stores with Chinese, Japanese, Korean, or Greek names have a page now." },
      { type: "fixed", text: "FaBdoku's card mode saves your results, streak, and badge." },
      { type: "fixed", text: "Daily game streaks work in New Zealand. During its summer, eleven of the games started over at 1 every day. Shadow Strike and Blade Dash now change at midnight UTC like the others." },
      { type: "improved", text: "The white theme is easier to read: no more pale text on white badges, charts, and cards." },
      { type: "improved", text: "The hero and venue lists on Trends lead to the events behind them." },
      { type: "improved", text: "The Meta page shows which season is running or coming up. Road to Nationals 2027 is ready for January 2." },
      { type: "improved", text: "Community matchups follow your edits and deletions, and count the heroes your opponents shared." },
      { type: "improved", text: "A new league shows up under \"My leagues\" right away, and its name can be in any script." },
      { type: "fixed", text: "Signing in on a bad connection, or after trying the site as a guest, no longer asks you to set up your profile again. The sign-in page also keeps what you type, or what your password manager fills in, while it is still loading." },
      { type: "fixed", text: "Team admins can rename their team and remove members whose profile is private." },
      { type: "improved", text: "The Players page shows every player's links and tags, and you can search for a tag." },
      { type: "improved", text: "The privacy page names the services that help run the site and says how long things are kept." },
    ],
  },
  {
    date: "December 2026",
    id: "december-2026",
    changes: [
      { type: "fixed", text: "Majors count as majors again. GEM stopped marking matches as rated in September, so Callings, Nationals, and Worlds imported since then were filed under Other and left out of top finishes, badges, and the rated boards." },
      { type: "fixed", text: "Imports know every current hero again. Matches with heroes from the latest sets used to arrive without a hero. The bookmarklet has this now, and the browser extension gets it with version 2.5." },
      { type: "fixed", text: "Quick Sync no longer gets stuck when you're signed out. Sign in or create an account, and your matches are still there to import." },
      { type: "improved", text: "Meta, Matchup Matrix, Weekly Reports, and Hot Takes open much faster, and Weekly Reports shows hero win rates again. Hot Takes now looks at the last 90 days." },
      { type: "fixed", text: "Your streaks, rating, and recent form are the same on every page. Matches from one day now count in the order you played them." },
      { type: "improved", text: "Season Wrapped opens with your newest year, lists every year with at least 5 matches, and names your Rival and Nemesis the same way as the rest of the site." },
      { type: "fixed", text: "Dates no longer show a day early on share cards, finishes, and recent matches if you live in the Americas." },
      { type: "fixed", text: "Share windows work again. Event results opened in a window cut down to the size of the event's row, and on phones most cards were missing their edges." },
      { type: "fixed", text: "The daily games no longer bring back the last puzzles of December in the first days of January." },
      { type: "fixed", text: "Timeline and Trivia got their facts checked. Timeline now runs up to December 2026, and two events from the same day fit in either order." },
      { type: "improved", text: "Connections has 81 new puzzles built from the card data, so every word belongs to one group only. Crossword clues about cards now name real cards with the right class." },
      { type: "fixed", text: "The newest heroes have their pictures in Matchup Mania and Hero Guesser." },
      { type: "improved", text: "Docs describe the site as it is today: how win rate is counted, every way to import, leagues, stores, tier lists, daily games, and the Discord bot." },
      { type: "new", text: "Mastery Pack: Assassin and Armory Deck: Dr. Mortimer cards are in card search and the Tier List Maker, along with the Outbreak cards and heroes revealed so far." },
      { type: "improved", text: "Arakni, Marionette; Cindra, Dracai of Retribution; Dash I/O; Fai, Rising Rebellion; Kassai of the Golden Sand; and Oscilio, Constella Intelligence now count as Living Legends." },
      { type: "new", text: "Block and Resource cards are in the Tier List Maker, including Soul of Existence, the first purple card." },
      { type: "improved", text: "From December 21, the daily FaBdoku card puzzle accepts Block and Resource cards and everything released since August, including Usurp the Shadow Throne and Mastery Pack: Assassin." },
      { type: "fixed", text: "The FaBdoku card picker only offers cards the day's puzzle can accept, so a newer card no longer costs you a guess." },
      { type: "fixed", text: "Card art is back in FaBdoku, the Tier List Maker, and everywhere else it had gone missing." },
    ],
  },
  {
    date: "August 2026",
    id: "august-2026",
    changes: [
      { type: "new", text: "Leagues: community-run leagues with standings computed from the matches you already import. Browse or create at /leagues; organizers set per-store schedules and scoring." },
      { type: "new", text: "League seasons: organizers can close a season and start fresh — the finished season is archived with a full recap, and podium finishers wear gold, silver, and bronze medals by their names." },
      { type: "new", text: "League invites: organizers and co-admins can invite players by username; invites arrive as a notification with one-click accept." },
      { type: "new", text: "Hide opponent names: a toggle on the Matches and Events pages masks every opponent — made for streams and event recap videos." },
      { type: "new", text: "Decklist links on placements: attach your decklist when logging a top-8 finish (or add it later from the event card) and it shows on your placement in the activity feed." },
      { type: "improved", text: "Activity feed: comments with counts, emoji reactions, Community/Friends scopes, and type filters." },
      { type: "new", text: "Shadow Strike joined the daily games — find all 8 matching ninja pairs in a 4×4 memory grid." },
      { type: "improved", text: "Daily games got a polish pass: animations, celebrations, and opt-in sound across the board." },
      { type: "new", text: "Tier List Maker: build FaB tier lists and share them as images, at /tierlist." },
      { type: "improved", text: "Browser extension 2.4: Quick Sync pulls just your newest GEM events — or everything since a date you pick — instead of a full export every time." },
    ],
  },
  {
    date: "July 2026",
    id: "july-2026",
    changes: [
      { type: "new", text: "Profile cosmetics! Earn coins by importing matches and completing achievements, then spend them in the new Shop." },
      { type: "new", text: "The Reliquary: buy code-rendered cosmetics — avatar frames, heraldic companions, auras, and nameplates — that decorate your profile." },
      { type: "new", text: "Gacha pulls with published odds, a pity guarantee for rare-or-better, and coin refunds on duplicates." },
      { type: "new", text: "Recent visitors row on profiles shows who recently stopped by, each with their equipped frame." },
      { type: "new", text: "Shareable avatar cards: copy or download a card of your decorated avatar and stats." },
      { type: "new", text: "Redesigned profile: one Customize drawer now holds background, border, emblems, links, badges, cosmetics, and account settings." },
      { type: "improved", text: "Shop-purchased backgrounds, trophy skins, and garden cursors now appear unlocked in their existing pickers." },
      { type: "new", text: "Match recycle bin: clearing your matches (including \"Clear & Import\") now moves them to a recycle bin you can restore from Settings for 30 days, instead of deleting them for good." },
      { type: "fixed", text: "\"Clear & Import\" now asks you to confirm — showing exactly how many matches will be removed — so a paste import can't wipe your history by accident." },
    ],
  },
  {
    date: "May 2026",
    id: "may-2026",
    changes: [
      { type: "improved", text: "Sidebar navigation simplified into Home, Meta, Community, Support, and Extras." },
      { type: "improved", text: "Social links moved into Support above the shop links to make the sidebar less confusing." },
      { type: "new", text: "Extras now contains Daily Games, Achievements, Versus, Docs, and Changelog." },
      { type: "new", text: "Achievements catalog page added so players can browse match, mastery, game, kudos, and special badges." },
      { type: "improved", text: "Profile menu cleaned up by removing Import, Daily Games, and Sign Out. Sign out remains in Settings." },
      { type: "improved", text: "Docs refreshed to match the current site structure and explain what each section offers." },
      { type: "improved", text: "Rosetta is the default visual direction, Grimoire was removed from appearance options, and Daylight readability was repaired." },
      { type: "improved", text: "Compact desktop sidebar now hides child links on tighter screens and uses the section subnav instead." },
    ],
  },
  {
    date: "Spring 2026",
    id: "spring-2026",
    changes: [
      { type: "new", text: "Friends page and profile menu access added so players can view friends, requests, and favorites more easily." },
      { type: "new", text: "Support page added with feedback, affiliate links, Discord, Discord bot, and X links." },
      { type: "improved", text: "Dashboard and public home received a visual polish pass with warmer Rosetta colors and cleaner card styling." },
      { type: "improved", text: "Profile background handling adjusted for the sidebar layout so profile art fills the content area more naturally." },
      { type: "improved", text: "Search results now support richer player and team rows, including profile images where available." },
      { type: "improved", text: "Settings were simplified by removing teams/groups settings, profile background chooser, extra themes, featured creators, and redundant data actions." },
      { type: "fixed", text: "Admin page performance improved by removing unused activity, poll, social, sitemap, and showcase management sections." },
    ],
  },
  {
    date: "March 2026",
    id: "march-2026",
    changes: [
      { type: "new", text: "Teams added with public team pages, roster stats, icons, backgrounds, roles, trophy cases, and shareable team cards." },
      { type: "new", text: "Hero Data Shield badges added to show how complete a player's hero data is." },
      { type: "new", text: "Kudos, friends-only profiles, profile showcase cards, and docs search added." },
      { type: "new", text: "Daily game suite expanded with FaBdoku, Crossword, Hero Guesser, Matchup Mania, Connections, Timeline, Trivia, Brute games, Ninja games, and word games." },
      { type: "improved", text: "Performance improved through memoized dashboard components, lazy listeners, lighter assets, and more focused admin queries." },
      { type: "fixed", text: "Share card capture, profile images, achievement tooltips, and game puzzle validation received stability fixes." },
    ],
  },
  {
    date: "February 2026",
    id: "february-2026",
    changes: [
      { type: "new", text: "Core match tracking launched with GEM imports, match history, event tracking, opponent records, profile pages, and leaderboards." },
      { type: "new", text: "Achievements, hero mastery, best finish cards, On This Day, trophy case, armory garden, and profile share cards added." },
      { type: "new", text: "Versus page, rivalry cards, activity feed, favorite players, public/private profiles, and Discord bot features added." },
      { type: "improved", text: "Byes, playoff detection, event type detection, venue parsing, and weekly/monthly rankings were refined." },
      { type: "fixed", text: "Import parsing, public profile permissions, social preview metadata, and timezone handling received early fixes." },
    ],
  },
];

function countByType(changes: Change[], type: ChangeType): number {
  return changes.filter((change) => change.type === type).length;
}

export default function ChangelogPage() {
  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 ring-1 ring-inset ring-amber-500/20">
          <SparklesIcon className="h-4 w-4 text-amber-400" />
        </div>
        <div>
          <h1 className="text-lg font-bold leading-tight text-fab-text">Changelog</h1>
          <p className="text-xs leading-tight text-fab-muted">Current and recent changes in FaB Stats</p>
        </div>
      </div>

      <div className="mx-auto flex max-w-5xl gap-10">
        <nav className="hidden max-h-[calc(100vh-6rem)] w-48 shrink-0 self-start overflow-y-auto lg:sticky lg:top-20 lg:block">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-fab-muted">Releases</p>
          <ul className="space-y-1">
            {changelog.map((entry) => (
              <li key={entry.id}>
                <a href={`#${entry.id}`} className="block py-0.5 text-sm text-fab-muted transition-colors hover:text-fab-text">
                  {entry.date}
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-fab-border pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fab-muted">Legend</p>
            <div className="space-y-1.5">
              {(["new", "improved", "fixed"] as ChangeType[]).map((type) => (
                <div key={type} className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${badgeStyles[type].dot}`} />
                  <span className="text-xs text-fab-dim">{badgeLabels[type]}</span>
                </div>
              ))}
            </div>
          </div>
        </nav>

        <div className="min-w-0 flex-1">
          <div>
            {changelog.map((entry, entryIdx) => {
              const newCount = countByType(entry.changes, "new");
              const improvedCount = countByType(entry.changes, "improved");
              const fixedCount = countByType(entry.changes, "fixed");

              return (
                <section key={entry.id} id={entry.id} className="relative pb-10">
                  {entryIdx < changelog.length - 1 && (
                    <div className="absolute bottom-0 left-[7px] top-[28px] hidden w-px bg-fab-border sm:block" />
                  )}

                  <div className="mb-4 flex items-start gap-4">
                    <div className="z-10 mt-1 hidden h-[15px] w-[15px] shrink-0 rounded-full border-2 border-fab-gold bg-fab-bg sm:flex" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-3">
                        <h2 className="text-xl font-semibold text-fab-text">{entry.date}</h2>
                        <div className="flex gap-1.5">
                          {newCount > 0 && <SummaryPill type="new" count={newCount} />}
                          {improvedCount > 0 && <SummaryPill type="improved" count={improvedCount} />}
                          {fixedCount > 0 && <SummaryPill type="fixed" count={fixedCount} />}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="sm:ml-[31px]">
                    <div className="overflow-hidden rounded-lg border border-fab-border bg-fab-surface">
                      <div className="divide-y divide-fab-border">
                        {entry.changes.map((change, index) => (
                          <div key={index} className="flex items-start gap-3 px-4 py-2.5">
                            <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${badgeStyles[change.type].bg}`}>
                              {badgeLabels[change.type]}
                            </span>
                            <span className="text-sm leading-relaxed text-fab-muted">{change.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-4 border-t border-fab-border pt-6 text-center">
            <a href="#" className="text-xs text-fab-muted transition-colors hover:text-fab-text">
              Back to top
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryPill({ type, count }: { type: ChangeType; count: number }) {
  return (
    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${badgeStyles[type].bg}`}>
      {count} {type}
    </span>
  );
}
