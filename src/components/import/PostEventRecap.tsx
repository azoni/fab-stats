"use client";
import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import type { SessionRecap } from "@/lib/session-recap";
import type { Achievement } from "@/types";
import { isBig, type BigFinish } from "@/lib/big-finishes";
import type { BadgeTierInfo } from "@/lib/badge-tiers";
import { TIER_VISUALS } from "@/lib/badge-tiers";
import { tierConfig } from "@/lib/mastery";
import { rarityColors } from "@/lib/achievements";
import { getCommunityMatchups } from "@/lib/hero-matchups";
import { AchievementIcon } from "@/components/gamification/AchievementIcons";
import { HeroImg } from "@/components/heroes/HeroImg";
import { BADGE_ICON_MAP } from "@/components/profile/BadgeIcons";
import { BadgeTierWrapper } from "@/components/profile/BadgeTierWrapper";
import { PackTeaser } from "@/components/wrapped/PackTeaser";
import { isPackOpen } from "@/lib/wrapped-pack-state";
import { useMatches } from "@/hooks/useMatches";
import { BestResult, OtherResult } from "./ImportedResult";
import { PlacementShareModal } from "./PlacementShareCard";

const rarityOrder: Record<Achievement["rarity"], number> = {
  legendary: 0, epic: 1, rare: 2, uncommon: 3, common: 4,
};

interface Props {
  recap: SessionRecap;
  onViewOpponents: () => void;
  onDashboard: () => void;
  onImportMore: () => void;
  importedCount: number;
  skippedCount: number;
  /** Matches that were saved already and got details they were missing */
  completedCount: number;
  newAchievements?: Achievement[];
  /** What was reached at the imported events, the biggest first */
  newResults?: BigFinish[];
  playerName?: string;
  matchBadgeTierUp?: { tier: BadgeTierInfo; count: number } | null;
  quickMode?: boolean;
  /** Shown right below the headline */
  children?: ReactNode;
}

export function PostEventRecap({ recap, onViewOpponents, onDashboard, onImportMore, importedCount, skippedCount, completedCount, newAchievements, newResults = [], playerName, matchBadgeTierUp, quickMode, children }: Props) {
  const { wins, losses, draws, winRate, bestStreak, heroInsights, newOpponents, sessionMatchups, missingOpponentHeroCount, eventCount, day2EventNames, newOverallWinRate, newTotalMatches, currentStreak } = recap;
  const total = wins + losses + draws;
  const { matches } = useMatches();
  // Many come to import because of it. Whoever knows their pack already sees the session first.
  const [packFirst] = useState(() => !isPackOpen());

  // Big imports (a new user dumping years of history) get a compact recap so
  // the celebration isn't a mile long. ≤10 events → full recap.
  const compact = eventCount > 10;

  const [best, ...otherResults] = newResults;
  const bigDay = !!best && isBig(best.score);
  const day2Elsewhere = day2EventNames.filter((name) => !newResults.some((r) => r.eventName === name));
  const hasNewAchievements = newAchievements && newAchievements.length > 0;

  // Share modal state — auto-open for the best result
  const [shareFinish, setShareFinish] = useState<BigFinish | null>(null);
  const [autoOpened, setAutoOpened] = useState(false);
  const [visibleResults, setVisibleResults] = useState(3);
  const [showAllAchievements, setShowAllAchievements] = useState(false);

  // Community win-rate context for the session's matchups (best-effort).
  const [communityMatchups, setCommunityMatchups] = useState<Map<string, { winRate: number; total: number }>>(new Map());
  useEffect(() => {
    if (compact || sessionMatchups.length === 0) return;
    let cancelled = false;
    getCommunityMatchups(sessionMatchups.map((m) => ({ heroPlayed: m.heroPlayed, opponentHero: m.opponentHero })))
      .then((map) => { if (!cancelled) setCommunityMatchups(map); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [compact, sessionMatchups]);

  // Not over the player's head while they add heroes, and the picture should show theirs
  const herolessLeft = recap.sessionMatches.some((m) => !m.heroPlayed || m.heroPlayed === "Unknown");

  useEffect(() => {
    if (!best || herolessLeft || autoOpened || !playerName) return;
    // Later for a big one, so its celebration has the page for itself
    const timer = setTimeout(
      () => {
        setShareFinish(best);
        setAutoOpened(true);
      },
      bigDay ? 3400 : 800,
    );
    return () => clearTimeout(timer);
  }, [best, bigDay, herolessLeft, autoOpened, playerName]);

  const imported = (
    <>
      <p className="text-fab-muted text-sm">
        {importedCount > 0
          ? <>{total} match{total === 1 ? "" : "es"} imported{skippedCount > 0 && <span className="text-fab-dim"> ({skippedCount} duplicate{skippedCount === 1 ? "" : "s"} skipped)</span>}</>
          : "Nothing new, these matches were all saved already"}
      </p>
      {completedCount > 0 && (
        <p className="text-fab-dim text-sm">Filled in missing details on {completedCount} match{completedCount === 1 ? "" : "es"} you already had</p>
      )}
    </>
  );
  const share = (finish: BigFinish) => (playerName ? () => setShareFinish(finish) : undefined);

  return (
    <div className="space-y-6 py-6">
      {/* Header. After a big result it's all about that. */}
      {bigDay ? (
        <BestResult finish={best} onShare={share(best)}>
          {imported}
        </BestResult>
      ) : (
        <div className="text-center">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 bg-fab-gold/15">
            <AchievementIcon
              icon={best ? "crown" : hasNewAchievements ? "star" : "trophy"}
              className="w-8 h-8 text-fab-gold"
            />
          </div>
          <h1 className="text-2xl font-bold text-fab-gold mb-1">
            {best ? "What a Finish!" : hasNewAchievements ? "Nice Session!" : quickMode ? "Sync Complete!" : "Import Complete!"}
          </h1>
          {imported}
        </div>
      )}

      {children}

      {packFirst && <PackTeaser matches={matches} afterImport />}

      {/* The other results of the import */}
      {best && !bigDay && <BestResult finish={best} onShare={share(best)} />}
      {otherResults.length > 0 && (
        <div className="space-y-3">
          <ul className="space-y-3">
            {otherResults.slice(0, visibleResults).map((finish) => (
              <OtherResult key={`${finish.eventName} ${finish.date}`} finish={finish} onShare={share(finish)} />
            ))}
          </ul>
          {otherResults.length > 3 && (
            <div className="flex justify-center">
              <button
                onClick={() => setVisibleResults((shown) => (shown < otherResults.length ? shown + 5 : 3))}
                className="px-4 py-2 rounded-lg bg-fab-surface border border-fab-border text-fab-text text-sm font-medium hover:bg-fab-surface-hover transition-colors"
              >
                {visibleResults < otherResults.length
                  ? `Show more results (${otherResults.length - visibleResults} remaining)`
                  : "Show less"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* A second day at an event that isn't among the results */}
      {day2Elsewhere.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-4">
          <AchievementIcon icon="trophy" className="w-6 h-6 text-indigo-300 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-indigo-200">
              You made Day 2{day2Elsewhere.length > 1 ? ` ×${day2Elsewhere.length}` : ""}!
            </p>
            <p className="text-xs text-fab-muted">
              <span className="text-fab-text font-medium">{day2Elsewhere.join(", ")}</span>. Only the top players grind into day two.
            </p>
          </div>
        </div>
      )}

      {/* Session Record Card — hidden in quick mode */}
      {!quickMode && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-5">
          <h2 className="text-xs font-semibold text-fab-dim uppercase tracking-wider mb-3">Session Record</h2>
          <div className="flex items-center justify-center gap-6 mb-4">
            <div className="text-center">
              <p className="text-3xl font-bold text-fab-win">{wins}</p>
              <p className="text-xs text-fab-muted">Wins</p>
            </div>
            <div className="text-4xl font-light text-fab-border">-</div>
            <div className="text-center">
              <p className="text-3xl font-bold text-fab-loss">{losses}</p>
              <p className="text-xs text-fab-muted">Losses</p>
            </div>
            {draws > 0 && (
              <>
                <div className="text-4xl font-light text-fab-border">-</div>
                <div className="text-center">
                  <p className="text-3xl font-bold text-fab-draw">{draws}</p>
                  <p className="text-xs text-fab-muted">Draws</p>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-center gap-4 text-sm">
            <span className={`font-semibold ${winRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
              {winRate.toFixed(0)}% Win Rate
            </span>
            {bestStreak >= 3 && (
              <span className="text-fab-gold flex items-center gap-1">
                <AchievementIcon icon="flame" className="w-4 h-4" />
                {bestStreak} Win Streak
              </span>
            )}
          </div>
        </div>
      )}

      {/* Insight Pills — hidden in quick mode + compact (large) imports */}
      {!quickMode && !compact && (heroInsights.length > 0 || currentStreak) && (
        <div className="space-y-2">
          {/* Tier-ups */}
          {heroInsights.filter((h) => h.tierUp).map((h) => {
            const config = tierConfig[h.newTier.tier];
            return (
              <div key={`tier-${h.heroName}`} className={`flex items-center gap-3 rounded-lg p-3 ${config.bg} border ${config.border}`}>
                <AchievementIcon icon="star" className={`w-5 h-5 ${config.color}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fab-text">
                    {h.heroName} — <span className={config.color}>{config.label}</span>
                  </p>
                  <p className="text-xs text-fab-muted">
                    Mastery tier up! Now at {h.newTotalMatches} matches.
                  </p>
                </div>
              </div>
            );
          })}

          {/* Win rate changes */}
          {heroInsights.filter((h) => h.previousWinRate !== null && !h.tierUp).map((h) => {
            const delta = h.newWinRate - (h.previousWinRate ?? 0);
            const isUp = delta > 0;
            if (Math.abs(delta) < 1) return null;
            return (
              <div key={`wr-${h.heroName}`} className="flex items-center gap-3 rounded-lg p-3 bg-fab-surface border border-fab-border">
                <AchievementIcon icon={isUp ? "trending" : "chart"} className={`w-5 h-5 ${isUp ? "text-fab-win" : "text-fab-loss"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fab-text">
                    {h.heroName} win rate{" "}
                    <span className={isUp ? "text-fab-win" : "text-fab-loss"}>
                      {isUp ? "+" : ""}{delta.toFixed(0)}%
                    </span>
                  </p>
                  <p className="text-xs text-fab-muted">
                    Now {h.newWinRate.toFixed(0)}% over {h.newTotalMatches} matches
                  </p>
                </div>
              </div>
            );
          })}

          {/* New heroes */}
          {heroInsights.filter((h) => h.previousWinRate === null).map((h) => (
            <div key={`new-${h.heroName}`} className="flex items-center gap-3 rounded-lg p-3 bg-fab-surface border border-fab-border">
              <AchievementIcon icon="sword" className="w-5 h-5 text-fab-gold" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-fab-text">
                  New hero: {h.heroName}
                </p>
                <p className="text-xs text-fab-muted">
                  {h.sessionWins}W-{h.sessionLosses}L{h.sessionDraws > 0 && `-${h.sessionDraws}D`} in first matches
                </p>
              </div>
            </div>
          ))}

          {/* Current streak */}
          {currentStreak && currentStreak.count >= 3 && (
            <div className={`flex items-center gap-3 rounded-lg p-3 ${
              currentStreak.type === "win" ? "bg-fab-win/10 border border-fab-win/30" : "bg-fab-loss/10 border border-fab-loss/30"
            }`}>
              <AchievementIcon icon="flame" className={`w-5 h-5 ${currentStreak.type === "win" ? "text-fab-win" : "text-fab-loss"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-fab-text">
                  {currentStreak.count}-game {currentStreak.type} streak
                </p>
                <p className="text-xs text-fab-muted">
                  {currentStreak.type === "win" ? "You're on fire!" : "Time to turn it around!"}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact summary line for large imports */}
      {compact && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-4 text-center">
          <p className="text-sm text-fab-muted">
            Imported <span className="font-semibold text-fab-text">{total}</span> matches across{" "}
            <span className="font-semibold text-fab-text">{eventCount}</span> events
            {newOpponents.length > 0 && (
              <> · <span className="font-semibold text-fab-text">{newOpponents.length}</span> new opponents</>
            )}
            .
          </p>
        </div>
      )}

      {/* New opponents — shown in both full and quick recaps */}
      {!compact && newOpponents.length > 0 && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-5">
          <h2 className="text-xs font-semibold text-fab-dim uppercase tracking-wider mb-3">
            {newOpponents.length} New Opponent{newOpponents.length === 1 ? "" : "s"} Faced
          </h2>
          <div className="flex flex-wrap gap-2">
            {newOpponents.slice(0, 12).map((o) => (
              <span key={o.name} className="inline-flex items-center gap-1.5 rounded-full border border-fab-border bg-fab-bg px-2.5 py-1 text-xs text-fab-text">
                {o.hero && <HeroImg name={o.hero} size="sm" />}
                {o.name}
              </span>
            ))}
            {newOpponents.length > 12 && (
              <span className="inline-flex items-center rounded-full border border-fab-border bg-fab-bg px-2.5 py-1 text-xs text-fab-dim">
                +{newOpponents.length - 12} more
              </span>
            )}
          </div>
        </div>
      )}

      {/* Session matchups with community context — full recap only */}
      {!compact && !quickMode && sessionMatchups.length > 0 && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-5">
          <h2 className="text-xs font-semibold text-fab-dim uppercase tracking-wider mb-3">Your Matchups This Session</h2>
          <div className="space-y-2">
            {sessionMatchups.slice(0, 8).map((m) => {
              const community = communityMatchups.get(`${m.heroPlayed}|${m.opponentHero}`);
              const mTotal = m.wins + m.losses + m.draws;
              return (
                <div key={`${m.heroPlayed}|${m.opponentHero}`} className="flex items-center gap-2 rounded-lg bg-fab-bg/60 p-2.5">
                  <HeroImg name={m.heroPlayed} size="sm" />
                  <span className="text-xs text-fab-dim">vs</span>
                  <HeroImg name={m.opponentHero} size="sm" />
                  <span className="ml-1 min-w-0 flex-1 truncate text-xs text-fab-muted">
                    {m.heroPlayed.split(",")[0]} <span className="text-fab-dim">into</span> {m.opponentHero.split(",")[0]}
                  </span>
                  <span className={`text-sm font-bold tabular-nums ${m.wins >= m.losses ? "text-fab-win" : "text-fab-loss"}`}>
                    {m.wins}-{m.losses}{m.draws > 0 ? `-${m.draws}` : ""}
                  </span>
                  {community && community.total >= 5 && (
                    <span className="hidden sm:inline text-[11px] text-fab-dim whitespace-nowrap" title={`${community.total} community matches`}>
                      · community {community.winRate}%
                    </span>
                  )}
                  <span className="sr-only">{mTotal} matches</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Fill-the-gaps nudge — encourage adding opponent heroes to unlock data */}
      {!quickMode && missingOpponentHeroCount > 0 && (
        <Link
          href="/matches"
          className="block rounded-lg border border-fab-gold/40 bg-fab-gold/[0.06] p-4 transition-colors hover:border-fab-gold/60 hover:bg-fab-gold/10"
        >
          <p className="text-sm font-semibold text-fab-gold">
            {missingOpponentHeroCount} match{missingOpponentHeroCount === 1 ? "" : "es"} missing opponent heroes
          </p>
          <p className="mt-0.5 text-xs text-fab-muted">
            Add them on the Matches page to unlock matchup win rates and richer stats →
          </p>
        </Link>
      )}

      {!packFirst && <PackTeaser matches={matches} afterImport />}

      {/* Badge Tier Up */}
      {matchBadgeTierUp && (() => {
        const Icon = BADGE_ICON_MAP["first-match"];
        const visual = TIER_VISUALS[matchBadgeTierUp.tier.tier];
        const isFirst = matchBadgeTierUp.tier.level === 1;
        return (
          <div className="flex items-center gap-3 rounded-lg p-4 bg-fab-gold/10 border border-fab-gold/30">
            <BadgeTierWrapper tier={matchBadgeTierUp.tier.tier} size="md">
              <div style={{ color: visual.ringColor !== "transparent" ? visual.ringColor : "#C9A84C" }}>
                {Icon && <Icon className="w-6 h-6" />}
              </div>
            </BadgeTierWrapper>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-fab-gold">
                {isFirst ? "Badge Earned: First Blood!" : `Badge Upgraded: ${matchBadgeTierUp.tier.label} Tier!`}
              </p>
              <p className="text-xs text-fab-muted">
                {matchBadgeTierUp.count} matches logged
                {matchBadgeTierUp.tier.nextThreshold && ` \u00b7 Next tier at ${matchBadgeTierUp.tier.nextThreshold}`}
              </p>
            </div>
          </div>
        );
      })()}

      {/* New Achievements */}
      {hasNewAchievements && (
        <div className="space-y-2">
          <h2 className="text-xs font-semibold text-fab-dim uppercase tracking-wider">
            {newAchievements.length === 1 ? "Achievement Unlocked!" : `${newAchievements.length} Achievements Unlocked!`}
          </h2>
          {[...newAchievements]
            .sort((a, b) => rarityOrder[a.rarity] - rarityOrder[b.rarity])
            .slice(0, showAllAchievements ? newAchievements.length : 4)
            .map((achievement) => {
              const colors = rarityColors[achievement.rarity];
              return (
                <div
                  key={achievement.id}
                  className={`flex items-center gap-3 rounded-lg p-3 ${colors.bg} border ${colors.border}`}
                >
                  <div className={`w-9 h-9 rounded-lg ${colors.bg} flex items-center justify-center shrink-0`}>
                    <AchievementIcon icon={achievement.icon} className={`w-5 h-5 ${colors.text}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-semibold ${colors.text}`}>{achievement.name}</p>
                      <span className={`text-[10px] font-medium uppercase tracking-wider ${colors.text} opacity-70`}>
                        {achievement.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-fab-muted">{achievement.description}</p>
                  </div>
                </div>
              );
            })}
          {newAchievements.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllAchievements((value) => !value)}
              className="text-xs font-semibold text-fab-gold hover:text-fab-gold-light transition-colors"
            >
              {showAllAchievements ? "Show fewer" : `View ${newAchievements.length - 4} more`}
            </button>
          )}
        </div>
      )}

      {/* Overall Stats — hidden in quick mode */}
      {!quickMode && (
        <div className="bg-fab-surface border border-fab-border rounded-lg p-4">
          <h2 className="text-xs font-semibold text-fab-dim uppercase tracking-wider mb-3">Your Overall Stats</h2>
          <div className="grid grid-cols-2 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-fab-text">{newTotalMatches}</p>
              <p className="text-xs text-fab-muted">Total Matches</p>
            </div>
            <div>
              <p className={`text-2xl font-bold ${newOverallWinRate >= 50 ? "text-fab-win" : "text-fab-loss"}`}>
                {newOverallWinRate.toFixed(1)}%
              </p>
              <p className="text-xs text-fab-muted">Overall Win Rate</p>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-3 justify-center flex-wrap">
        {!quickMode && (
          <button onClick={onViewOpponents} className="px-6 min-h-[48px] py-3 rounded-md font-semibold bg-fab-gold text-fab-bg hover:bg-fab-gold-light active:bg-fab-gold-light transition-colors">
            View Opponent Stats
          </button>
        )}
        <button onClick={onDashboard} className={`px-6 min-h-[48px] py-3 rounded-md font-semibold transition-colors ${quickMode ? "bg-fab-gold text-fab-bg hover:bg-fab-gold-light active:bg-fab-gold-light" : "bg-fab-surface border border-fab-border text-fab-text hover:bg-fab-surface-hover active:bg-fab-surface-hover"}`}>
          Dashboard
        </button>
        {!quickMode && (
          <button onClick={onImportMore} className="px-6 min-h-[48px] py-3 rounded-md font-semibold bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text active:bg-fab-surface-hover transition-colors">
            Import More
          </button>
        )}
      </div>

      {/* Placement Share Modal */}
      {shareFinish && playerName && (
        <PlacementShareModal
          playerName={playerName}
          finish={shareFinish}
          onClose={() => setShareFinish(null)}
        />
      )}
    </div>
  );
}
