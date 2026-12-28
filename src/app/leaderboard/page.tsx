"use client";
import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLeaderboard } from "@/hooks/useLeaderboard";
import { useMatches } from "@/hooks/useMatches";
import { useAuth } from "@/contexts/AuthContext";
import { computeOpponentStats } from "@/lib/stats";
import { getWeekStart, getMonthStart } from "@/lib/leaderboard";
import { countQualifyingTabs, computeUserRanks, computeUserRanksByTab, type LeaderboardRank } from "@/lib/leaderboard-ranks";
import { HeroShieldBadge } from "@/components/profile/HeroShieldBadge";
import { TeamBadge } from "@/components/profile/TeamBadge";
import { LeagueBadge } from "@/components/leagues/LeagueBadge";
import { computePowerLevel, getPowerTier } from "@/lib/power-level";
import { TrophyIcon } from "@/components/icons/NavIcons";
import { playerHref } from "@/lib/constants";
import { loadAllKudosCounts, loadAllKudosGivenCounts, KUDOS_TYPES, type KudosCountsEntry } from "@/lib/kudos";
import { loadAllGameStats, TRACKED_GAME_COUNT, type GameLeaderboardEntry } from "@/lib/game-leaderboard";
import { ErrorState } from "@/components/ui/ErrorState";
import type { LeaderboardEntry, OpponentStats } from "@/types";
import { WinRateRing } from "@/components/charts/WinRateRing";
import { HeroImg } from "@/components/heroes/HeroImg";
import { Tooltip } from "@/components/ui/tooltip";
import { PageHero } from "@/components/ui/PageHero";
import { Crest } from "@/components/cosmetics/Ornaments";
import { spec, type Material } from "@/components/cosmetics/materials";

const SITE_CREATOR = "azoni";

type Tab = "elo" | "winrate" | "volume" | "mostwins" | "mostlosses" | "streaks" | "draws" | "drawrate" | "lowdrawrate" | "fewestdraws" | "byes" | "byerate" | "balanced" | "events" | "eventgrinder" | "rated" | "ratedstreak" | "heroes" | "dedication" | "loyaltyrate" | "hotstreak" | "coldstreak" | "weeklymatches" | "weeklywins" | "monthlymatches" | "monthlywins" | "monthlywinrate" | "earnings" | "armorywinrate" | "armoryattendance" | "armorymatches" | "top8s" | "top8s_superarmory" | "top8s_skirmish" | "top8s_pq" | "top8s_rtn" | "top8s_showdown" | "top8s_bh" | "top8s_battlegrounds" | "top8s_calling" | "top8s_nationals" | "top8s_protour" | "top8s_worlds" | "top8s_path" | "powerlevel" | "uniqueopponents" | "silvermedals" | "lossstreak" | "globetrotter" | "leaderboardcount" | "kudos_total" | "kudos_props" | "kudos_good_sport" | "kudos_skilled" | "kudos_helpful" | "kudos_given_total" | "kudos_given_props" | "kudos_given_good_sport" | "kudos_given_skilled" | "kudos_given_helpful" | "games_total" | "games_winrate" | "games_streak" | "games_variety" | "games_fabdoku" | "games_crossword" | "games_heroguesser" | "games_matchupmania" | "games_trivia" | "games_timeline" | "games_connections" | "games_rampage" | "games_knockout" | "games_brutebrawl" | "games_ninjacombo" | "games_shadowstrike" | "games_bladedash";

function isKudosTab(tab: Tab): boolean {
  return tab.startsWith("kudos_") && !tab.startsWith("kudos_given_");
}

function isKudosGivenTab(tab: Tab): boolean {
  return tab.startsWith("kudos_given_");
}

function kudosField(tab: Tab): "total" | "props" | "good_sport" | "skilled" | "helpful" {
  return tab.replace("kudos_given_", "").replace("kudos_", "") as "total" | "props" | "good_sport" | "skilled" | "helpful";
}

function isGameTab(tab: Tab): boolean {
  return tab.startsWith("games_");
}

// ── Tab definitions ──

const tabs: { id: Tab; label: string; description: string }[] = [
  { id: "elo", label: "ELO Rating", description: "ELO rating computed from match history. Higher-stakes wins count more. Requires 10+ matches." },
  { id: "winrate", label: "Win Rate", description: "Highest overall win percentage. Requires 100+ matches." },
  { id: "volume", label: "Most Matches", description: "Players who have logged the most matches." },
  { id: "mostwins", label: "Most Wins", description: "Players with the most total wins." },
  { id: "mostlosses", label: "Most Losses", description: "Players with the most total losses. Dedication personified." },
  { id: "weeklymatches", label: "Weekly Matches", description: "Most matches played in the last 7 days." },
  { id: "weeklywins", label: "Weekly Wins", description: "Most wins in the last 7 days." },
  { id: "monthlymatches", label: "Monthly Matches", description: "Most matches played in the last 30 days." },
  { id: "monthlywins", label: "Monthly Wins", description: "Most wins in the last 30 days." },
  { id: "monthlywinrate", label: "Monthly Win %", description: "Highest win rate in the last 30 days. Requires 5+ matches." },
  { id: "events", label: "Event Wins", description: "Most event tournament victories." },
  { id: "eventgrinder", label: "Event Grinder", description: "Most events attended." },
  { id: "top8s", label: "Top 8s", description: "Most playoff finishes (Top 8 or better) across all events." },
  { id: "top8s_superarmory", label: "Super Armory", description: "Most Top 8+ or undefeated finishes at Super Armory events." },
  { id: "top8s_skirmish", label: "Skirmish", description: "Most Top 8+ finishes at Skirmish events." },
  { id: "top8s_pq", label: "ProQuest", description: "Most Top 8+ finishes at ProQuest events." },
  { id: "top8s_rtn", label: "RTN", description: "Most Top 8+ finishes at Road to Nationals events." },
  { id: "top8s_showdown", label: "Showdown", description: "Most Top 8+ finishes at Showdown events." },
  { id: "top8s_bh", label: "Battle Hardened", description: "Most Top 8+ finishes at Battle Hardened events." },
  { id: "top8s_battlegrounds", label: "Battlegrounds", description: "Most Top 8+ finishes at Battlegrounds events." },
  { id: "top8s_calling", label: "Calling", description: "Most Top 8+ finishes at The Calling events." },
  { id: "top8s_nationals", label: "Nationals", description: "Most Top 8+ finishes at Nationals events." },
  { id: "top8s_protour", label: "Pro Tour", description: "Most Top 8+ finishes at Pro Tour events." },
  { id: "top8s_worlds", label: "Worlds", description: "Most Top 8+ finishes at World Championship events." },
  { id: "top8s_path", label: "Path to PT", description: "Most Top 8+ finishes at Path to Pro Tour events." },
  { id: "earnings", label: "Earnings", description: "Highest lifetime prize earnings." },
  { id: "streaks", label: "Best Streak", description: "Longest win streak of all time." },
  { id: "hotstreak", label: "Hot Streak", description: "Longest active win streak right now." },
  { id: "coldstreak", label: "Cold Streak", description: "Longest active losing streak. Nowhere to go but up." },
  { id: "heroes", label: "Variety", description: "Most unique heroes played." },
  { id: "dedication", label: "Loyalty", description: "Most matches played with a single hero." },
  { id: "loyaltyrate", label: "Loyalty %", description: "Highest percentage of matches with a single hero. Requires 20+ matches." },
  { id: "rated", label: "Win %", description: "Highest win rate in rated matches. Requires 5+ rated matches." },
  { id: "ratedstreak", label: "Streak", description: "Best rated match win streak." },
  { id: "armorywinrate", label: "Win %", description: "Highest win rate at Armory events. Requires 5+ matches." },
  { id: "armoryattendance", label: "Attendance", description: "Most Armory events attended." },
  { id: "armorymatches", label: "Matches", description: "Most matches played at Armory events." },
  { id: "draws", label: "Draws", description: "Most draws of all time." },
  { id: "drawrate", label: "Draw %", description: "Highest draw rate. Requires 10+ matches." },
  { id: "lowdrawrate", label: "Low Draw %", description: "Lowest draw rate by percentage. Requires 50+ matches." },
  { id: "fewestdraws", label: "Fewest Draws", description: "Most matches played without drawing. Decisive players. Requires 50+ matches." },
  { id: "byes", label: "Byes", description: "Most byes received." },
  { id: "byerate", label: "Bye %", description: "Highest bye rate. Requires 10+ matches." },
  { id: "balanced", label: "Balanced", description: "Closest win rate to 50%. Perfectly balanced. Requires 20+ matches." },
  { id: "uniqueopponents", label: "Opponents", description: "Most unique opponents faced. Requires 5+ unique opponents." },
  { id: "silvermedals", label: "Silver Collector", description: "Most 2nd place (Finalist) finishes. Always the bridesmaid..." },
  { id: "lossstreak", label: "Loss Streak", description: "Longest losing streak of all time. We've all been there." },
  { id: "globetrotter", label: "Globe Trotter", description: "Most unique venues played at. Requires 2+ venues." },
  { id: "leaderboardcount", label: "Collector", description: "Qualified for the most leaderboard categories. The ultimate completionist." },
  { id: "powerlevel", label: "Power Level", description: "Composite score (0–99) based on win rate, match volume, events, streaks, heroes, rated performance, and earnings." },
  { id: "kudos_total", label: "Overall", description: "Most total kudos received from the community." },
  { id: "kudos_props", label: "Props", description: "Most 'Props' kudos — recognized as a great player." },
  { id: "kudos_good_sport", label: "Good Sport", description: "Most 'Good Sport' kudos — great sportsmanship and attitude." },
  { id: "kudos_skilled", label: "Skilled", description: "Most 'Skilled' kudos — impressive gameplay and deck building." },
  { id: "kudos_helpful", label: "Helpful", description: "Most 'Helpful' kudos — goes out of their way to help others." },
  { id: "kudos_given_total", label: "Overall", description: "Most total kudos given to other players." },
  { id: "kudos_given_props", label: "Props", description: "Most 'Props' kudos given to other players." },
  { id: "kudos_given_good_sport", label: "Good Sport", description: "Most 'Good Sport' kudos given to other players." },
  { id: "kudos_given_skilled", label: "Skilled", description: "Most 'Skilled' kudos given to other players." },
  { id: "kudos_given_helpful", label: "Helpful", description: "Most 'Helpful' kudos given to other players." },
  { id: "games_total", label: "Total Played", description: "Most total daily games played across all game types." },
  { id: "games_winrate", label: "Win Rate", description: "Highest overall win rate across all daily games. Requires 20+ games." },
  { id: "games_streak", label: "Best Streak", description: "Longest win streak across any daily game." },
  { id: "games_variety", label: "Variety", description: "Most different daily games played. Requires 2+ games." },
  { id: "games_fabdoku", label: "FaBdoku", description: "Most FaBdoku games played." },
  { id: "games_crossword", label: "Crossword", description: "Fastest crossword solve time. Requires at least 1 win." },
  { id: "games_heroguesser", label: "Hero Guesser", description: "Highest Hero Guesser win rate. Requires 5+ games." },
  { id: "games_matchupmania", label: "Matchup Mania", description: "Highest Matchup Mania best score." },
  { id: "games_trivia", label: "Trivia", description: "Most total correct trivia answers." },
  { id: "games_timeline", label: "Timeline", description: "Most total correct timeline placements." },
  { id: "games_connections", label: "Connections", description: "Most perfect Connections games (zero mistakes)." },
  { id: "games_rampage", label: "Rhinar's Rampage", description: "Highest best damage in Rhinar's Rampage." },
  { id: "games_knockout", label: "Kayo's Knockout", description: "Highest best damage in Kayo's Knockout." },
  { id: "games_brutebrawl", label: "Brute Brawl", description: "Highest best damage in Brute Brawl." },
  { id: "games_ninjacombo", label: "Katsu's Combo", description: "Highest best damage in Katsu's Combo." },
  { id: "games_shadowstrike", label: "Shadow Strike", description: "Fastest Shadow Strike clear. Requires at least 1 win." },
  { id: "games_bladedash", label: "Blade Dash", description: "Fastest Blade Dash solve. Requires at least 1 win." },
];

const tabMap = Object.fromEntries(tabs.map((t) => [t.id, t]));

// ── Category grouping ──

interface Category {
  id: string;
  label: string;
  tabs: Tab[];
  adminOnly?: boolean;
}

// Keep the richer leaderboard set available while grouping it into scannable sections.
const allCategories: Category[] = [
  { id: "overall", label: "Overall", tabs: ["elo", "winrate", "volume", "mostwins", "mostlosses"] },
  { id: "recent", label: "Recent", tabs: ["weeklymatches", "weeklywins", "monthlymatches", "monthlywins", "monthlywinrate"] },
  { id: "events", label: "Events & Top 8s", tabs: ["events", "eventgrinder", "top8s", "top8s_superarmory", "top8s_skirmish", "top8s_pq", "top8s_rtn", "top8s_showdown", "top8s_bh", "top8s_battlegrounds", "top8s_calling", "top8s_nationals", "top8s_protour", "top8s_worlds", "top8s_path"] },
  { id: "rated", label: "Rated", tabs: ["rated", "ratedstreak"] },
  { id: "armory", label: "Armory", tabs: ["armorywinrate", "armoryattendance", "armorymatches"] },
  { id: "streaks", label: "Streaks", tabs: ["streaks", "hotstreak", "coldstreak", "lossstreak"] },
  { id: "heroes", label: "Heroes", tabs: ["heroes", "dedication", "loyaltyrate"] },
  { id: "table", label: "Table Stories", tabs: ["draws", "drawrate", "lowdrawrate", "fewestdraws", "byes", "byerate", "balanced", "uniqueopponents", "silvermedals", "globetrotter", "leaderboardcount", "earnings"] },
  { id: "kudos", label: "Kudos", tabs: ["kudos_total", "kudos_props", "kudos_good_sport", "kudos_skilled", "kudos_helpful"] },
  { id: "kudos_given", label: "Kudos Given", tabs: ["kudos_given_total", "kudos_given_props", "kudos_given_good_sport", "kudos_given_skilled", "kudos_given_helpful"] },
  { id: "games", label: "Daily Games", tabs: ["games_total", "games_winrate", "games_streak", "games_variety", "games_fabdoku", "games_crossword", "games_heroguesser", "games_matchupmania", "games_trivia", "games_timeline", "games_connections", "games_rampage", "games_knockout", "games_brutebrawl", "games_ninjacombo", "games_shadowstrike", "games_bladedash"] },
  { id: "power", label: "Power Level", tabs: ["powerlevel"], adminOnly: true },
];

function categoryForTab(tab: Tab): string {
  return allCategories.find((c) => c.tabs.includes(tab))?.id || "overall";
}

// ── Helpers ──

const TOP8_EVENT_TYPE_MAP: Record<string, string> = {
  top8s_superarmory: "Super Armory",
  top8s_skirmish: "Skirmish",
  top8s_pq: "ProQuest",
  top8s_rtn: "Road to Nationals",
  top8s_showdown: "Showdown",
  top8s_bh: "Battle Hardened",
  top8s_battlegrounds: "Battlegrounds",
  top8s_calling: "The Calling",
  top8s_nationals: "Nationals",
  top8s_protour: "Pro Tour",
  top8s_worlds: "Worlds",
  top8s_path: "Path to Pro Tour",
};

function getTop8Count(entry: LeaderboardEntry, eventType?: string): number {
  if (!eventType) return entry.totalTop8s ?? 0;
  return Math.max(entry.top8sByEventType?.[eventType] ?? 0, entry.minorTop8sByEventType?.[eventType] ?? 0);
}

function formatRate(rate: number): string {
  return `${rate.toFixed(1)}%`;
}

// Unified stat extraction for any entry + tab
function getStat(entry: LeaderboardEntry, tab: Tab): { value: string; sub: string; color: string; rate?: number } {
  switch (tab) {
    case "elo": {
      const elo = entry.eloRating ?? 0;
      const tierLabel = elo >= 1600 ? "Master" : elo >= 1500 ? "Diamond" : elo >= 1400 ? "Platinum" : elo >= 1300 ? "Gold" : elo >= 1200 ? "Silver" : elo >= 1100 ? "Bronze" : "Iron";
      return { value: String(elo), sub: `${tierLabel} · ${formatRate(entry.winRate)} WR`, color: elo >= 1400 ? "text-purple-400" : elo >= 1200 ? "text-fab-gold" : "text-fab-dim" };
    }
    case "winrate":
      return { value: formatRate(entry.winRate), sub: `${entry.totalWins}W-${entry.totalLosses}L${entry.totalDraws > 0 ? `-${entry.totalDraws}D` : ""}`, color: entry.winRate >= 50 ? "text-fab-win" : "text-fab-loss", rate: entry.winRate };
    case "volume":
      return { value: String(entry.totalMatches), sub: `${entry.totalWins}W-${entry.totalLosses}L (${formatRate(entry.winRate)})`, color: "text-fab-text" };
    case "mostwins":
      return { value: String(entry.totalWins), sub: `wins (${formatRate(entry.winRate)})`, color: "text-fab-win" };
    case "mostlosses":
      return { value: String(entry.totalLosses), sub: `${entry.totalMatches} matches (${formatRate(entry.winRate)})`, color: "text-fab-loss" };
    case "weeklymatches":
      return { value: String(entry.weeklyMatches), sub: `${entry.weeklyWins}W (7d)`, color: "text-fab-text" };
    case "weeklywins":
      return { value: String(entry.weeklyWins), sub: `of ${entry.weeklyMatches} matches`, color: "text-fab-win" };
    case "monthlymatches":
      return { value: String(entry.monthlyMatches ?? 0), sub: `${entry.monthlyWins ?? 0}W (30d)`, color: "text-fab-text" };
    case "monthlywins":
      return { value: String(entry.monthlyWins ?? 0), sub: `of ${entry.monthlyMatches ?? 0} matches`, color: "text-fab-win" };
    case "monthlywinrate": {
      const mr = entry.monthlyWinRate ?? 0;
      return { value: formatRate(mr), sub: `${entry.monthlyWins ?? 0}W / ${entry.monthlyMatches ?? 0} (30d)`, color: mr >= 50 ? "text-fab-win" : "text-fab-loss", rate: mr };
    }
    case "streaks":
      return { value: String(entry.longestWinStreak), sub: `best streak${entry.currentStreakType === "win" && entry.currentStreakCount > 1 ? ` / ${entry.currentStreakCount} current` : ""}`, color: "text-fab-win" };
    case "hotstreak":
      return { value: String(entry.currentStreakCount), sub: "wins running", color: "text-fab-win" };
    case "coldstreak":
      return { value: String(entry.currentStreakCount), sub: "losses running", color: "text-fab-loss" };
    case "draws":
      return { value: String(entry.totalDraws), sub: `${entry.totalMatches} matches (${formatRate(entry.winRate)})`, color: "text-fab-text" };
    case "drawrate": {
      const dr = entry.totalMatches > 0 ? (entry.totalDraws / entry.totalMatches) * 100 : 0;
      return { value: formatRate(dr), sub: `${entry.totalDraws} draws / ${entry.totalMatches} matches`, color: "text-fab-draw", rate: dr };
    }
    case "events":
      return { value: String(entry.eventWins), sub: `wins / ${entry.eventsPlayed} events`, color: "text-fab-gold" };
    case "eventgrinder":
      return { value: String(entry.eventsPlayed), sub: `events (${entry.eventWins} wins)`, color: "text-fab-gold" };
    case "rated":
      return { value: formatRate(entry.ratedWinRate), sub: `${entry.ratedWins}W / ${entry.ratedMatches} rated${entry.ratedWinStreak > 0 ? ` / ${entry.ratedWinStreak} streak` : ""}`, color: entry.ratedWinRate >= 50 ? "text-fab-win" : "text-fab-loss", rate: entry.ratedWinRate };
    case "ratedstreak":
      return { value: String(entry.ratedWinStreak), sub: `rated wins in a row (${formatRate(entry.ratedWinRate)})`, color: "text-fab-win" };
    case "heroes":
      return { value: String(entry.uniqueHeroes), sub: "heroes played", color: "text-purple-400" };
    case "dedication":
      return { value: String(entry.topHeroMatches), sub: entry.topHero, color: "text-fab-gold" };
    case "loyaltyrate": {
      const lr = entry.totalMatches > 0 ? (entry.topHeroMatches / entry.totalMatches) * 100 : 0;
      return { value: formatRate(lr), sub: `${entry.topHero} (${entry.topHeroMatches}/${entry.totalMatches})`, color: "text-fab-gold", rate: lr };
    }
    case "earnings":
      return { value: `$${(entry.earnings ?? 0).toLocaleString()}`, sub: "lifetime earnings", color: "text-fab-gold" };
    case "armorywinrate":
      return { value: formatRate(entry.armoryWinRate), sub: `${entry.armoryWins}W / ${entry.armoryMatches} armory`, color: entry.armoryWinRate >= 50 ? "text-fab-win" : "text-fab-loss", rate: entry.armoryWinRate };
    case "armoryattendance":
      return { value: String(entry.armoryEvents ?? 0), sub: `${entry.armoryMatches} matches across events`, color: "text-fab-text" };
    case "armorymatches":
      return { value: String(entry.armoryMatches), sub: `${entry.armoryWins} wins (${entry.armoryMatches > 0 ? formatRate(entry.armoryWinRate) : "0%"})`, color: "text-fab-text" };
    case "lowdrawrate": {
      const ldr = entry.totalMatches > 0 ? (entry.totalDraws / entry.totalMatches) * 100 : 0;
      return { value: formatRate(ldr), sub: `${entry.totalDraws} draws / ${entry.totalMatches} matches`, color: ldr === 0 ? "text-fab-win" : "text-fab-text", rate: ldr };
    }
    case "fewestdraws":
      return { value: String(entry.totalDraws), sub: `in ${entry.totalMatches} matches (${formatRate(entry.winRate)})`, color: entry.totalDraws === 0 ? "text-fab-win" : "text-fab-text" };
    case "balanced": {
      const dist = Math.abs(entry.winRate - 50);
      return { value: formatRate(entry.winRate), sub: `${entry.totalWins}W-${entry.totalLosses}L (${dist.toFixed(1)}% from 50%)`, color: "text-purple-400", rate: entry.winRate };
    }
    case "byes":
      return { value: String(entry.totalByes ?? 0), sub: `${entry.totalMatches} matches`, color: "text-fab-text" };
    case "byerate": {
      const br = entry.totalMatches > 0 ? ((entry.totalByes ?? 0) / entry.totalMatches) * 100 : 0;
      return { value: formatRate(br), sub: `${entry.totalByes ?? 0} byes in ${entry.totalMatches} matches`, color: "text-fab-text", rate: br };
    }
    case "top8s":
      return { value: String(entry.totalTop8s ?? 0), sub: "playoff finishes", color: "text-fab-gold" };
    case "uniqueopponents":
      return { value: String(entry.uniqueOpponents ?? 0), sub: `across ${entry.totalMatches} matches`, color: "text-purple-400" };
    case "silvermedals":
      return { value: String(entry.totalFinalists ?? 0), sub: `2nd places (${entry.totalTop8s ?? 0} total Top 8s)`, color: "text-sky-400" };
    case "lossstreak":
      return { value: String(entry.longestLossStreak ?? 0), sub: `losses in a row (${formatRate(entry.winRate)} WR)`, color: "text-fab-loss" };
    case "globetrotter":
      return { value: String(entry.uniqueVenues ?? 0), sub: `venues (${entry.eventsPlayed} events)`, color: "text-green-400" };
    case "leaderboardcount": {
      const lbCount = countQualifyingTabs(entry);
      return { value: String(lbCount), sub: "leaderboards qualified", color: "text-fab-gold" };
    }
    case "powerlevel": {
      const pl = computePowerLevel(entry);
      const tier = getPowerTier(pl);
      return { value: String(pl), sub: `${tier.label} · ${formatRate(entry.winRate)} WR`, color: tier.textColor };
    }
    default:
      if (tab.startsWith("top8s_") && TOP8_EVENT_TYPE_MAP[tab]) {
        return { value: String(getTop8Count(entry, TOP8_EVENT_TYPE_MAP[tab])), sub: `${entry.totalTop8s ?? 0} total Top 8s`, color: "text-fab-gold" };
      }
      return { value: "—", sub: "", color: "text-fab-dim" };
  }
}

// Kudos-specific stat extraction (uses KudosCountsEntry instead of LeaderboardEntry)
function getKudosStat(entry: KudosCountsEntry, tab: Tab): { value: string; sub: string; color: string; rate?: number } {
  const field = kudosField(tab);
  const count = entry[field] as number;
  const isGiven = isKudosGivenTab(tab);
  const suffix = isGiven ? " given" : "";
  if (tab === "kudos_total" || tab === "kudos_given_total") {
    const parts: string[] = [];
    if (entry.props > 0) parts.push(`${entry.props} Props`);
    if (entry.good_sport > 0) parts.push(`${entry.good_sport} Sport`);
    if (entry.skilled > 0) parts.push(`${entry.skilled} Skilled`);
    if (entry.helpful > 0) parts.push(`${entry.helpful} Helpful`);
    return { value: String(count), sub: parts.slice(0, 3).join(" · ") || ("kudos" + suffix), color: "text-fab-gold" };
  }
  return { value: String(count), sub: `${entry.total} total${suffix}`, color: "text-fab-gold" };
}

// Game-specific stat extraction (uses GameLeaderboardEntry)
function getGameStat(entry: GameLeaderboardEntry, tab: Tab): { value: string; sub: string; color: string; rate?: number } {
  switch (tab) {
    case "games_total":
      return { value: String(entry.totalGamesPlayed), sub: `${entry.totalGamesWon} won (${entry.gamesWithActivity}/${TRACKED_GAME_COUNT} games)`, color: "text-fab-text" };
    case "games_winrate":
      return { value: formatRate(entry.overallWinRate), sub: `${entry.totalGamesWon}W / ${entry.totalGamesPlayed} games`, color: entry.overallWinRate >= 50 ? "text-fab-win" : "text-fab-loss", rate: entry.overallWinRate };
    case "games_streak":
      return { value: String(entry.bestMaxStreak), sub: "best win streak", color: "text-fab-win" };
    case "games_variety":
      return { value: `${entry.gamesWithActivity}/${TRACKED_GAME_COUNT}`, sub: `${entry.totalGamesPlayed} total played`, color: "text-purple-400" };
    case "games_fabdoku": {
      const s = entry.fabdoku;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      const wr = s.gamesPlayed > 0 ? (s.gamesWon / s.gamesPlayed) * 100 : 0;
      return { value: String(s.gamesPlayed), sub: `${s.gamesWon}W (${formatRate(wr)})`, color: "text-emerald-400" };
    }
    case "games_crossword": {
      const s = entry.crossword;
      if (!s || !s.bestSolveTime) return { value: "—", sub: "", color: "text-fab-dim" };
      const mins = Math.floor(s.bestSolveTime / 60);
      const secs = s.bestSolveTime % 60;
      return { value: `${mins}:${String(secs).padStart(2, "0")}`, sub: `${s.gamesPlayed} played · ${s.gamesWon} won`, color: "text-blue-400" };
    }
    case "games_heroguesser": {
      const s = entry.heroguesser;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      const wr = s.gamesPlayed > 0 ? (s.gamesWon / s.gamesPlayed) * 100 : 0;
      return { value: formatRate(wr), sub: `${s.gamesWon}W / ${s.gamesPlayed} games`, color: wr >= 50 ? "text-fab-win" : "text-purple-400", rate: wr };
    }
    case "games_matchupmania": {
      const s = entry.matchupmania;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: `${s.bestScore}/10`, sub: `${s.totalCorrect} total correct · ${s.gamesPlayed} played`, color: "text-orange-400" };
    }
    case "games_trivia": {
      const s = entry.trivia;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.totalCorrect), sub: `correct answers · ${s.gamesPlayed} played`, color: "text-red-400" };
    }
    case "games_timeline": {
      const s = entry.timeline;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.totalCorrect), sub: `correct · ${s.gamesPlayed} played`, color: "text-cyan-400" };
    }
    case "games_connections": {
      const s = entry.connections;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.perfectGames), sub: `perfect · ${s.gamesWon}W / ${s.gamesPlayed} played`, color: "text-yellow-400" };
    }
    case "games_rampage": {
      const s = entry.rhinarsrampage;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.bestDamage), sub: `best dmg · ${s.gamesWon}W / ${s.gamesPlayed} played`, color: "text-red-400" };
    }
    case "games_knockout": {
      const s = entry.kayosknockout;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.bestDamage), sub: `best dmg · ${s.gamesWon}W / ${s.gamesPlayed} played`, color: "text-red-400" };
    }
    case "games_brutebrawl": {
      const s = entry.brutebrawl;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.bestDamage), sub: `best dmg · ${s.gamesWon}W / ${s.gamesPlayed} played`, color: "text-red-400" };
    }
    case "games_ninjacombo": {
      const s = entry.ninjacombo;
      if (!s) return { value: "—", sub: "", color: "text-fab-dim" };
      return { value: String(s.bestDamage), sub: `best dmg · ${s.gamesWon}W / ${s.gamesPlayed} played`, color: "text-cyan-400" };
    }
    case "games_shadowstrike": {
      const s = entry.shadowstrike;
      if (!s || !s.bestTimeMs) return { value: "—", sub: "", color: "text-fab-dim" };
      const totalSecs = Math.floor(s.bestTimeMs / 1000);
      return { value: `${Math.floor(totalSecs / 60)}:${String(totalSecs % 60).padStart(2, "0")}`, sub: `best ${s.bestFlips || "?"} flips · ${s.gamesPlayed} played`, color: "text-indigo-400" };
    }
    case "games_bladedash": {
      const s = entry.bladedash;
      if (!s || !s.bestTimeMs) return { value: "—", sub: "", color: "text-fab-dim" };
      const totalSecs = Math.floor(s.bestTimeMs / 1000);
      return { value: `${Math.floor(totalSecs / 60)}:${String(totalSecs % 60).padStart(2, "0")}`, sub: `${s.perfectGames} perfect · ${s.gamesPlayed} played`, color: "text-pink-400" };
    }
    default:
      return { value: "—", sub: "", color: "text-fab-dim" };
  }
}

// Check if tab shows a rate (for progress bars)
function isRateTab(tab: Tab): boolean {
  return ["winrate", "monthlywinrate", "rated", "armorywinrate", "loyaltyrate", "drawrate", "lowdrawrate", "byerate", "balanced", "games_winrate", "games_heroguesser"].includes(tab);
}

// ── Empty state messages ──

function getEmptyMessage(tab: Tab): string {
  switch (tab) {
    case "winrate": return "Players need at least 100 matches to appear here.";
    case "rated": return "Players need at least 5 rated matches to appear here.";
    case "hotstreak": return "No one is on a 2+ win streak right now.";
    case "coldstreak": return "No one is on a 2+ loss streak right now. Lucky them.";
    case "ratedstreak": return "No players have a rated win streak yet.";
    case "mostlosses": return "No players have any losses yet.";
    case "lowdrawrate": case "fewestdraws": return "Players need at least 50 matches to appear here.";
    case "balanced": return "Players need at least 20 matches to appear here.";
    case "weeklymatches": case "weeklywins": return "No one has logged matches in the last 7 days yet.";
    case "monthlymatches": case "monthlywins": return "No one has logged matches in the last 30 days yet.";
    case "monthlywinrate": return "Players need at least 5 matches in the last 30 days to appear here.";
    case "earnings": return "No players have entered their earnings yet.";
    case "armorywinrate": return "Players need at least 5 Armory matches to appear here.";
    case "armoryattendance": return "No players have attended Armory events yet.";
    case "armorymatches": return "No players have Armory matches yet.";
    case "drawrate": return "Players need at least 10 matches and 1 draw to appear here.";
    case "byes": return "No players have received byes yet.";
    case "byerate": return "Players need at least 10 matches and 1 bye to appear here.";
    case "loyaltyrate": return "Players need at least 20 matches to appear here.";
    case "uniqueopponents": return "Players need at least 5 unique opponents to appear here.";
    case "silvermedals": return "No players have 2nd place finishes yet.";
    case "lossstreak": return "No players have a 2+ game loss streak yet. Lucky everyone.";
    case "globetrotter": return "Players need at least 2 unique venues to appear here.";
    case "leaderboardcount": return "Players need at least 5 matches to appear here.";
    case "powerlevel": return "Players need at least 10 matches to get a Power Level.";
    case "kudos_total": return "No players have received kudos yet. Give kudos from player profiles!";
    case "kudos_props": case "kudos_good_sport": case "kudos_skilled": case "kudos_helpful":
      return "No players have received this type of kudos yet.";
    case "kudos_given_total": return "No players have given kudos yet. Give kudos from player profiles!";
    case "kudos_given_props": case "kudos_given_good_sport": case "kudos_given_skilled": case "kudos_given_helpful":
      return "No players have given this type of kudos yet.";
    case "games_total": return "No players have played any daily games yet.";
    case "games_winrate": return "Players need at least 20 daily games to appear here.";
    case "games_streak": return "No players have a daily game win streak yet.";
    case "games_variety": return "Players need to play at least 2 different daily games to appear here.";
    case "games_fabdoku": return "No players have played FaBdoku yet.";
    case "games_crossword": return "No players have solved a crossword yet.";
    case "games_heroguesser": return "Players need at least 5 Hero Guesser games to appear here.";
    case "games_matchupmania": return "No players have played Matchup Mania yet.";
    case "games_trivia": return "No players have played Trivia yet.";
    case "games_timeline": return "No players have played Timeline yet.";
    case "games_connections": return "No players have any perfect Connections games yet.";
    case "games_shadowstrike": return "No players have cleared Shadow Strike yet.";
    case "games_bladedash": return "No players have finished Blade Dash yet.";
    default:
      if (tab.startsWith("top8s")) return "No players have Top 8 finishes in this category yet.";
      return "Import matches to appear on the leaderboard.";
  }
}

const PAGE_SIZE = 50;

// ── Main Page ──

export default function LeaderboardPage() {
  // useSearchParams needs a Suspense boundary now that this page prerenders
  // OUTSIDE AuthGuard (public path) — without it the whole export fails.
  return (
    <Suspense fallback={null}>
      <LeaderboardPageInner />
    </Suspense>
  );
}

function LeaderboardPageInner() {
  const { user, isAdmin } = useAuth();
  // Every tab ranks on scalar fields (+ the top-8 count maps), all of which
  // the compact snapshot carries.
  const { entries, loading, error: lbError, reload: reloadLeaderboard } = useLeaderboard(isAdmin ? "all" : "public", { compact: true });
  const { matches } = useMatches();
  const searchParams = useSearchParams();

  const visibleTabSet = new Set(allCategories.flatMap((c) => c.tabs));
  const initialTab = (searchParams.get("tab") as Tab) || "winrate";
  const validInitialTab = visibleTabSet.has(initialTab) && tabs.some((t) => t.id === initialTab) ? initialTab : "winrate";

  const [activeTab, setActiveTabRaw] = useState<Tab>(validInitialTab);
  const [activeCategory, setActiveCategory] = useState(categoryForTab(validInitialTab));

  // Keep the active pill visible inside the horizontally scrolling strips —
  // deep links (?tab=...) select pills that can sit far offscreen.
  const categoryStripRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    for (const strip of [categoryStripRef.current, tabStripRef.current]) {
      const active = strip?.querySelector<HTMLElement>("[data-active]");
      active?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeCategory, activeTab]);

  const setActiveTab = (tab: Tab) => {
    setActiveTabRaw(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
  };
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  // Kudos data (loaded from separate collection)
  const [kudosData, setKudosData] = useState<KudosCountsEntry[]>([]);
  const [kudosGivenData, setKudosGivenData] = useState<KudosCountsEntry[]>([]);
  const [kudosLoading, setKudosLoading] = useState(false);
  const kudosLoaded = useRef(false);
  const kudosGivenLoaded = useRef(false);

  // Load kudos data when kudos category is first selected
  useEffect(() => {
    if (activeCategory !== "kudos" || kudosLoaded.current) return;
    kudosLoaded.current = true;
    setKudosLoading(true);
    loadAllKudosCounts().then(setKudosData).catch(() => {}).finally(() => setKudosLoading(false));
  }, [activeCategory]);

  // Load kudos given data when kudos_given category is first selected
  useEffect(() => {
    if (activeCategory !== "kudos_given" || kudosGivenLoaded.current) return;
    kudosGivenLoaded.current = true;
    setKudosLoading(true);
    loadAllKudosGivenCounts().then(setKudosGivenData).catch(() => {}).finally(() => setKudosLoading(false));
  }, [activeCategory]);

  // Game stats data (loaded from separate collections)
  const [gameData, setGameData] = useState<GameLeaderboardEntry[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const gamesLoaded = useRef(false);

  // Load game stats when games category is first selected
  useEffect(() => {
    if (activeCategory !== "games" || gamesLoaded.current) return;
    gamesLoaded.current = true;
    setGamesLoading(true);
    loadAllGameStats().then(setGameData).catch(() => {}).finally(() => setGamesLoading(false));
  }, [activeCategory]);

  const kudosMap = useMemo(() => {
    const m = new Map<string, KudosCountsEntry>();
    for (const e of kudosData) m.set(e.uid, e);
    return m;
  }, [kudosData]);

  const kudosGivenMap = useMemo(() => {
    const m = new Map<string, KudosCountsEntry>();
    for (const e of kudosGivenData) m.set(e.uid, e);
    return m;
  }, [kudosGivenData]);

  const gamesMap = useMemo(() => {
    const m = new Map<string, GameLeaderboardEntry>();
    for (const e of gameData) m.set(e.userId, e);
    return m;
  }, [gameData]);

  // Filter categories by admin access
  const categories = useMemo(() => isAdmin ? allCategories : allCategories.filter((c) => !c.adminOnly), [isAdmin]);

  const h2hMap = useMemo(() => {
    if (!user || matches.length === 0) return new Map<string, OpponentStats>();
    const oppStats = computeOpponentStats(matches);
    const map = new Map<string, OpponentStats>();
    for (const opp of oppStats) {
      map.set(opp.opponentName.toLowerCase(), opp);
    }
    return map;
  }, [user, matches]);

  const currentWeekStart = useMemo(() => getWeekStart(), []);
  const currentMonthStart = useMemo(() => getMonthStart(), []);

  // Filter out hideFromGuests entries when viewer is not logged in
  const visibleEntries = useMemo(() => {
    if (user || isAdmin) return entries;
    return entries.filter((e) => !e.hideFromGuests);
  }, [entries, user, isAdmin]);

  const ranked = useMemo(() => {
    switch (activeTab) {
      case "elo":
        return [...visibleEntries].filter((e) => (e.eloRating ?? 0) > 0 && e.totalMatches >= 10).sort((a, b) => (b.eloRating ?? 0) - (a.eloRating ?? 0) || b.totalMatches - a.totalMatches);
      case "winrate":
        return [...visibleEntries].filter((e) => e.totalMatches >= 100).sort((a, b) => b.winRate - a.winRate || b.totalMatches - a.totalMatches);
      case "volume":
        return [...visibleEntries].sort((a, b) => b.totalMatches - a.totalMatches);
      case "mostwins":
        return [...visibleEntries].filter((e) => e.totalWins > 0).sort((a, b) => b.totalWins - a.totalWins || b.winRate - a.winRate);
      case "mostlosses":
        return [...visibleEntries].filter((e) => e.totalLosses > 0).sort((a, b) => b.totalLosses - a.totalLosses || b.totalMatches - a.totalMatches);
      case "weeklymatches":
        return [...visibleEntries].filter((e) => e.weekStart === currentWeekStart && e.weeklyMatches > 0).sort((a, b) => b.weeklyMatches - a.weeklyMatches || b.weeklyWins - a.weeklyWins);
      case "weeklywins":
        return [...visibleEntries].filter((e) => e.weekStart === currentWeekStart && e.weeklyWins > 0).sort((a, b) => b.weeklyWins - a.weeklyWins || b.weeklyMatches - a.weeklyMatches);
      case "monthlymatches":
        return [...visibleEntries].filter((e) => e.monthStart === currentMonthStart && (e.monthlyMatches ?? 0) > 0).sort((a, b) => (b.monthlyMatches ?? 0) - (a.monthlyMatches ?? 0) || (b.monthlyWins ?? 0) - (a.monthlyWins ?? 0));
      case "monthlywins":
        return [...visibleEntries].filter((e) => e.monthStart === currentMonthStart && (e.monthlyWins ?? 0) > 0).sort((a, b) => (b.monthlyWins ?? 0) - (a.monthlyWins ?? 0) || (b.monthlyMatches ?? 0) - (a.monthlyMatches ?? 0));
      case "monthlywinrate":
        return [...visibleEntries].filter((e) => e.monthStart === currentMonthStart && (e.monthlyMatches ?? 0) >= 5).sort((a, b) => (b.monthlyWinRate ?? 0) - (a.monthlyWinRate ?? 0) || (b.monthlyMatches ?? 0) - (a.monthlyMatches ?? 0));
      case "streaks":
        return [...visibleEntries].filter((e) => e.longestWinStreak > 0).sort((a, b) => b.longestWinStreak - a.longestWinStreak || b.totalMatches - a.totalMatches);
      case "draws":
        return [...visibleEntries].filter((e) => e.totalDraws > 0).sort((a, b) => b.totalDraws - a.totalDraws || b.totalMatches - a.totalMatches);
      case "drawrate":
        return [...visibleEntries].filter((e) => e.totalDraws > 0 && e.totalMatches >= 10).sort((a, b) => {
          const aRate = (a.totalDraws / a.totalMatches) * 100;
          const bRate = (b.totalDraws / b.totalMatches) * 100;
          return bRate - aRate || b.totalDraws - a.totalDraws;
        });
      case "events":
        return [...visibleEntries].filter((e) => e.eventsPlayed > 0).sort((a, b) => b.eventWins - a.eventWins || b.eventsPlayed - a.eventsPlayed);
      case "rated":
        return [...visibleEntries].filter((e) => e.ratedMatches >= 5).sort((a, b) => b.ratedWinRate - a.ratedWinRate || b.ratedMatches - a.ratedMatches);
      case "ratedstreak":
        return [...visibleEntries].filter((e) => e.ratedWinStreak > 0).sort((a, b) => b.ratedWinStreak - a.ratedWinStreak || b.ratedWinRate - a.ratedWinRate);
      case "heroes":
        return [...visibleEntries].filter((e) => e.uniqueHeroes > 0).sort((a, b) => b.uniqueHeroes - a.uniqueHeroes || b.totalMatches - a.totalMatches);
      case "dedication":
        return [...visibleEntries].filter((e) => e.topHeroMatches > 0).sort((a, b) => b.topHeroMatches - a.topHeroMatches || b.totalMatches - a.totalMatches);
      case "loyaltyrate":
        return [...visibleEntries].filter((e) => e.topHeroMatches > 0 && e.totalMatches >= 20).sort((a, b) => {
          const aRate = (a.topHeroMatches / a.totalMatches) * 100;
          const bRate = (b.topHeroMatches / b.totalMatches) * 100;
          return bRate - aRate || b.topHeroMatches - a.topHeroMatches;
        });
      case "hotstreak":
        return [...visibleEntries].filter((e) => e.currentStreakType === "win" && e.currentStreakCount >= 2).sort((a, b) => b.currentStreakCount - a.currentStreakCount || b.winRate - a.winRate);
      case "coldstreak":
        return [...visibleEntries].filter((e) => e.currentStreakType === "loss" && e.currentStreakCount >= 2).sort((a, b) => b.currentStreakCount - a.currentStreakCount || a.winRate - b.winRate);
      case "eventgrinder":
        return [...visibleEntries].filter((e) => e.eventsPlayed > 0).sort((a, b) => b.eventsPlayed - a.eventsPlayed || b.eventWins - a.eventWins);
      case "earnings":
        return [...visibleEntries].filter((e) => (e.earnings ?? 0) > 0).sort((a, b) => (b.earnings ?? 0) - (a.earnings ?? 0));
      case "armorywinrate":
        return [...visibleEntries].filter((e) => e.armoryMatches >= 5).sort((a, b) => b.armoryWinRate - a.armoryWinRate || b.armoryMatches - a.armoryMatches);
      case "armoryattendance":
        return [...visibleEntries].filter((e) => (e.armoryEvents ?? 0) > 0).sort((a, b) => (b.armoryEvents ?? 0) - (a.armoryEvents ?? 0) || b.armoryMatches - a.armoryMatches);
      case "armorymatches":
        return [...visibleEntries].filter((e) => e.armoryMatches > 0).sort((a, b) => b.armoryMatches - a.armoryMatches || b.armoryWins - a.armoryWins);
      case "lowdrawrate":
        return [...visibleEntries].filter((e) => e.totalMatches >= 50).sort((a, b) => {
          const aRate = a.totalMatches > 0 ? (a.totalDraws / a.totalMatches) : 0;
          const bRate = b.totalMatches > 0 ? (b.totalDraws / b.totalMatches) : 0;
          return aRate - bRate || b.totalMatches - a.totalMatches;
        });
      case "fewestdraws":
        return [...visibleEntries].filter((e) => e.totalMatches >= 50).sort((a, b) => a.totalDraws - b.totalDraws || b.totalMatches - a.totalMatches);
      case "balanced":
        return [...visibleEntries].filter((e) => e.totalMatches >= 20).sort((a, b) => Math.abs(a.winRate - 50) - Math.abs(b.winRate - 50) || b.totalMatches - a.totalMatches);
      case "byes":
        return [...visibleEntries].filter((e) => (e.totalByes ?? 0) > 0).sort((a, b) => (b.totalByes ?? 0) - (a.totalByes ?? 0) || b.totalMatches - a.totalMatches);
      case "byerate":
        return [...visibleEntries].filter((e) => (e.totalByes ?? 0) > 0 && e.totalMatches >= 10).sort((a, b) => {
          const aRate = ((a.totalByes ?? 0) / a.totalMatches) * 100;
          const bRate = ((b.totalByes ?? 0) / b.totalMatches) * 100;
          return bRate - aRate || (b.totalByes ?? 0) - (a.totalByes ?? 0);
        });
      case "top8s":
        return [...visibleEntries].filter((e) => (e.totalTop8s ?? 0) > 0).sort((a, b) => (b.totalTop8s ?? 0) - (a.totalTop8s ?? 0) || b.eventWins - a.eventWins);
      case "top8s_superarmory":
      case "top8s_skirmish":
      case "top8s_pq":
      case "top8s_rtn":
      case "top8s_showdown":
      case "top8s_bh":
      case "top8s_battlegrounds":
      case "top8s_calling":
      case "top8s_nationals":
      case "top8s_protour":
      case "top8s_worlds":
      case "top8s_path": {
        const eventType = TOP8_EVENT_TYPE_MAP[activeTab];
        return [...visibleEntries].filter((e) => getTop8Count(e, eventType) > 0).sort((a, b) => getTop8Count(b, eventType) - getTop8Count(a, eventType) || (b.totalTop8s ?? 0) - (a.totalTop8s ?? 0));
      }
      case "uniqueopponents":
        return [...visibleEntries].filter((e) => (e.uniqueOpponents ?? 0) >= 5).sort((a, b) => (b.uniqueOpponents ?? 0) - (a.uniqueOpponents ?? 0) || b.totalMatches - a.totalMatches);
      case "silvermedals":
        return [...visibleEntries].filter((e) => (e.totalFinalists ?? 0) > 0).sort((a, b) => (b.totalFinalists ?? 0) - (a.totalFinalists ?? 0) || (b.totalTop8s ?? 0) - (a.totalTop8s ?? 0));
      case "lossstreak":
        return [...visibleEntries].filter((e) => (e.longestLossStreak ?? 0) >= 2).sort((a, b) => (b.longestLossStreak ?? 0) - (a.longestLossStreak ?? 0) || b.totalMatches - a.totalMatches);
      case "globetrotter":
        return [...visibleEntries].filter((e) => (e.uniqueVenues ?? 0) >= 2).sort((a, b) => (b.uniqueVenues ?? 0) - (a.uniqueVenues ?? 0) || b.eventsPlayed - a.eventsPlayed);
      case "leaderboardcount": {
        // Decorate once: the comparator used to run 42 predicates per entry
        // per comparison (~3.8M calls for a 3,800-entry sort).
        const counts = new Map(visibleEntries.map((e) => [e.userId, countQualifyingTabs(e)]));
        return [...visibleEntries].filter((e) => e.totalMatches >= 5).sort((a, b) => (counts.get(b.userId) ?? 0) - (counts.get(a.userId) ?? 0) || b.totalMatches - a.totalMatches);
      }
      case "powerlevel": {
        const power = new Map(visibleEntries.map((e) => [e.userId, computePowerLevel(e)]));
        return [...visibleEntries].filter((e) => e.totalMatches >= 10).sort((a, b) => (power.get(b.userId) ?? 0) - (power.get(a.userId) ?? 0) || b.totalMatches - a.totalMatches);
      }
      case "kudos_total":
      case "kudos_props":
      case "kudos_good_sport":
      case "kudos_skilled":
      case "kudos_helpful": {
        const field = kudosField(activeTab);
        return [...visibleEntries]
          .filter((e) => (kudosMap.get(e.userId)?.[field] ?? 0) > 0)
          .sort((a, b) => (kudosMap.get(b.userId)?.[field] ?? 0) - (kudosMap.get(a.userId)?.[field] ?? 0) || (kudosMap.get(b.userId)?.total ?? 0) - (kudosMap.get(a.userId)?.total ?? 0));
      }
      case "kudos_given_total":
      case "kudos_given_props":
      case "kudos_given_good_sport":
      case "kudos_given_skilled":
      case "kudos_given_helpful": {
        const field = kudosField(activeTab);
        return [...visibleEntries]
          .filter((e) => e.username !== SITE_CREATOR && (kudosGivenMap.get(e.userId)?.[field] ?? 0) > 0)
          .sort((a, b) => (kudosGivenMap.get(b.userId)?.[field] ?? 0) - (kudosGivenMap.get(a.userId)?.[field] ?? 0) || (kudosGivenMap.get(b.userId)?.total ?? 0) - (kudosGivenMap.get(a.userId)?.total ?? 0));
      }
      case "games_total":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.totalGamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.totalGamesPlayed ?? 0) - (gamesMap.get(a.userId)?.totalGamesPlayed ?? 0) || (gamesMap.get(b.userId)?.totalGamesWon ?? 0) - (gamesMap.get(a.userId)?.totalGamesWon ?? 0));
      case "games_winrate":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.totalGamesPlayed ?? 0) >= 20)
          .sort((a, b) => (gamesMap.get(b.userId)?.overallWinRate ?? 0) - (gamesMap.get(a.userId)?.overallWinRate ?? 0) || (gamesMap.get(b.userId)?.totalGamesPlayed ?? 0) - (gamesMap.get(a.userId)?.totalGamesPlayed ?? 0));
      case "games_streak":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.bestMaxStreak ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.bestMaxStreak ?? 0) - (gamesMap.get(a.userId)?.bestMaxStreak ?? 0) || (gamesMap.get(b.userId)?.totalGamesPlayed ?? 0) - (gamesMap.get(a.userId)?.totalGamesPlayed ?? 0));
      case "games_variety":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.gamesWithActivity ?? 0) >= 2)
          .sort((a, b) => (gamesMap.get(b.userId)?.gamesWithActivity ?? 0) - (gamesMap.get(a.userId)?.gamesWithActivity ?? 0) || (gamesMap.get(b.userId)?.totalGamesPlayed ?? 0) - (gamesMap.get(a.userId)?.totalGamesPlayed ?? 0));
      case "games_fabdoku":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.fabdoku?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.fabdoku?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.fabdoku?.gamesPlayed ?? 0) || (gamesMap.get(b.userId)?.fabdoku?.gamesWon ?? 0) - (gamesMap.get(a.userId)?.fabdoku?.gamesWon ?? 0));
      case "games_crossword":
        return [...visibleEntries]
          .filter((e) => {
            const s = gamesMap.get(e.userId)?.crossword;
            return s && s.bestSolveTime && s.bestSolveTime > 0 && s.gamesWon > 0;
          })
          .sort((a, b) => (gamesMap.get(a.userId)?.crossword?.bestSolveTime ?? Infinity) - (gamesMap.get(b.userId)?.crossword?.bestSolveTime ?? Infinity));
      case "games_heroguesser":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.heroguesser?.gamesPlayed ?? 0) >= 5)
          .sort((a, b) => {
            const aG = gamesMap.get(a.userId)?.heroguesser;
            const bG = gamesMap.get(b.userId)?.heroguesser;
            const aWR = aG && aG.gamesPlayed > 0 ? (aG.gamesWon / aG.gamesPlayed) * 100 : 0;
            const bWR = bG && bG.gamesPlayed > 0 ? (bG.gamesWon / bG.gamesPlayed) * 100 : 0;
            return bWR - aWR || (bG?.gamesPlayed ?? 0) - (aG?.gamesPlayed ?? 0);
          });
      case "games_matchupmania":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.matchupmania?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.matchupmania?.bestScore ?? 0) - (gamesMap.get(a.userId)?.matchupmania?.bestScore ?? 0) || (gamesMap.get(b.userId)?.matchupmania?.totalCorrect ?? 0) - (gamesMap.get(a.userId)?.matchupmania?.totalCorrect ?? 0));
      case "games_trivia":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.trivia?.totalCorrect ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.trivia?.totalCorrect ?? 0) - (gamesMap.get(a.userId)?.trivia?.totalCorrect ?? 0) || (gamesMap.get(b.userId)?.trivia?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.trivia?.gamesPlayed ?? 0));
      case "games_timeline":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.timeline?.totalCorrect ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.timeline?.totalCorrect ?? 0) - (gamesMap.get(a.userId)?.timeline?.totalCorrect ?? 0) || (gamesMap.get(b.userId)?.timeline?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.timeline?.gamesPlayed ?? 0));
      case "games_connections":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.connections?.perfectGames ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.connections?.perfectGames ?? 0) - (gamesMap.get(a.userId)?.connections?.perfectGames ?? 0) || (gamesMap.get(b.userId)?.connections?.gamesWon ?? 0) - (gamesMap.get(a.userId)?.connections?.gamesWon ?? 0));
      case "games_rampage":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.rhinarsrampage?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.rhinarsrampage?.bestDamage ?? 0) - (gamesMap.get(a.userId)?.rhinarsrampage?.bestDamage ?? 0) || (gamesMap.get(b.userId)?.rhinarsrampage?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.rhinarsrampage?.gamesPlayed ?? 0));
      case "games_knockout":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.kayosknockout?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.kayosknockout?.bestDamage ?? 0) - (gamesMap.get(a.userId)?.kayosknockout?.bestDamage ?? 0) || (gamesMap.get(b.userId)?.kayosknockout?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.kayosknockout?.gamesPlayed ?? 0));
      case "games_brutebrawl":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.brutebrawl?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.brutebrawl?.bestDamage ?? 0) - (gamesMap.get(a.userId)?.brutebrawl?.bestDamage ?? 0) || (gamesMap.get(b.userId)?.brutebrawl?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.brutebrawl?.gamesPlayed ?? 0));
      case "games_ninjacombo":
        return [...visibleEntries]
          .filter((e) => (gamesMap.get(e.userId)?.ninjacombo?.gamesPlayed ?? 0) > 0)
          .sort((a, b) => (gamesMap.get(b.userId)?.ninjacombo?.bestDamage ?? 0) - (gamesMap.get(a.userId)?.ninjacombo?.bestDamage ?? 0) || (gamesMap.get(b.userId)?.ninjacombo?.gamesPlayed ?? 0) - (gamesMap.get(a.userId)?.ninjacombo?.gamesPlayed ?? 0));
      case "games_shadowstrike":
        return [...visibleEntries]
          .filter((e) => {
            const s = gamesMap.get(e.userId)?.shadowstrike;
            return s && s.bestTimeMs > 0 && s.gamesWon > 0;
          })
          .sort((a, b) => (gamesMap.get(a.userId)?.shadowstrike?.bestTimeMs || Infinity) - (gamesMap.get(b.userId)?.shadowstrike?.bestTimeMs || Infinity));
      case "games_bladedash":
        return [...visibleEntries]
          .filter((e) => {
            const s = gamesMap.get(e.userId)?.bladedash;
            return s && s.bestTimeMs > 0 && s.gamesWon > 0;
          })
          .sort((a, b) => (gamesMap.get(a.userId)?.bladedash?.bestTimeMs || Infinity) - (gamesMap.get(b.userId)?.bladedash?.bestTimeMs || Infinity));
      default:
        return visibleEntries;
    }
  }, [visibleEntries, activeTab, currentWeekStart, currentMonthStart, kudosMap, kudosGivenMap, gamesMap]);

  // Search filter
  const filtered = useMemo(() => {
    if (!search.trim()) return ranked;
    const q = search.trim().toLowerCase();
    return ranked.filter((e) =>
      e.displayName.toLowerCase().includes(q) || e.username.toLowerCase().includes(q)
    );
  }, [ranked, search]);

  // Current user's rank
  const myRank = useMemo(() => {
    if (!user) return null;
    const idx = ranked.findIndex((e) => e.userId === user.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [ranked, user]);

  // All top-5 rankings across every board
  const myRanks = useMemo(() => {
    if (!user) return [];
    return computeUserRanks(visibleEntries, user.uid);
  }, [visibleEntries, user]);
  const myEntry = useMemo(
    () => (user ? visibleEntries.find((e) => e.userId === user.uid) : undefined),
    [visibleEntries, user],
  );

  const [myRanksOpen, setMyRanksOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("fab-my-ranks-open") === "true";
  });

  const isSearching = search.trim().length > 0;
  const activeCategoryObj = categories.find((c) => c.id === activeCategory) || categories[0];
  const tabLabel = tabMap[activeTab]?.label || "";

  // User's rank for each sub-tab in the current category
  const mySubTabRanks = useMemo(() => {
    if (!user) return new Map<string, number>();
    if (activeCategory === "kudos" || activeCategory === "kudos_given") {
      const data = activeCategory === "kudos_given" ? kudosGivenData : kudosData;
      const adminEntry = activeCategory === "kudos_given" ? visibleEntries.find((e) => e.username === SITE_CREATOR) : null;
      const adminUid = adminEntry?.userId;
      const map = new Map<string, number>();
      for (const tabId of activeCategoryObj.tabs) {
        const field = kudosField(tabId as Tab);
        const sorted = [...data].filter((e) => e[field] > 0 && !(adminUid && e.uid === adminUid)).sort((a, b) => b[field] - a[field]);
        const idx = sorted.findIndex((e) => e.uid === user.uid);
        if (idx >= 0) map.set(tabId, idx + 1);
      }
      return map;
    }
    if (activeCategory === "games") {
      // Game tabs use separate data; compute ranks inline
      const map = new Map<string, number>();
      for (const tabId of activeCategoryObj.tabs) {
        // Re-use the ranked useMemo logic would be complex; instead do a quick inline rank
        const userGame = gamesMap.get(user.uid);
        if (!userGame) continue;
        const stat = getGameStat(userGame, tabId as Tab);
        if (stat.value === "—" || stat.value === "0" || stat.value === "0/11") continue;
        // Count how many users rank above this user in the current ranked list for this tab
        // Simple approach: find user's position in ranked (already computed for activeTab)
        if (tabId === activeTab) {
          const idx = ranked.findIndex((e) => e.userId === user.uid);
          if (idx >= 0) map.set(tabId, idx + 1);
        }
      }
      return map;
    }
    return computeUserRanksByTab(visibleEntries, user.uid, activeCategoryObj.tabs);
  }, [visibleEntries, user, activeCategoryObj.tabs, activeCategory, kudosData, kudosGivenData, gamesMap, activeTab, ranked]);

  function selectCategory(catId: string) {
    const cat = categories.find((c) => c.id === catId);
    if (!cat) return;
    setActiveCategory(catId);
    setActiveTab(cat.tabs[0]);
    setPage(0);
    setSearch("");
  }

  function selectTab(tabId: Tab) {
    setActiveTab(tabId);
    setPage(0);
    setSearch("");
  }

  // Podium (top 3) + paginated list. The podium is PAGE-INDEPENDENT: it exists
  // whenever we're not searching and there are ≥3 entries, and it always occupies
  // ranks 1–3. The list below indexes ONLY into the remaining entries
  // (listEntries), so pages never overlap and the total/rank don't shift as you
  // navigate. (The old code re-sliced `filtered` per page, duplicating 3 rows at
  // each boundary and flipping the page count.) `showPodium` is render-only.
  const hasPodium = !isSearching && filtered.length >= 3;
  const podium = hasPodium ? filtered.slice(0, 3) : [];
  const listEntries = hasPodium ? filtered.slice(3) : filtered;
  const showPodium = hasPodium && page === 0;

  const pageEntries = listEntries.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const totalFiltered = listEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <PageHero
        eyebrow="Rankings"
        title={(
          <span className="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span>Community leaderboards</span>
            {ranked.length > 0 && <span className="text-xs font-bold uppercase tracking-[0.12em] text-fab-muted">{ranked.length} ranked</span>}
          </span>
        )}
        icon={<TrophyIcon className="h-4 w-4 text-fab-gold" />}
        actions={(
          <div className="relative w-full sm:w-72">
            <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fab-dim pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              placeholder="Search players..."
              className="w-full rounded-md border border-fab-border bg-fab-bg py-2.5 pl-9 pr-3 text-sm text-fab-text placeholder:text-fab-dim focus:border-fab-gold/50 focus:outline-none"
            />
          </div>
        )}
      />
      {/* ── Header ── */}
      <div className="hidden">
        <img src="/assets/icons/podium.webp" alt="" className="absolute right-0 top-1/2 -translate-y-1/2 w-20 h-20 object-contain opacity-[0.12] pointer-events-none" />
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center ring-1 ring-inset ring-amber-500/20">
            <TrophyIcon className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fab-text leading-tight">Leaderboard</h1>
            <p className="text-xs text-fab-muted leading-tight">
              {ranked.length} player{ranked.length !== 1 ? "s" : ""} ranked
            </p>
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fab-dim pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            placeholder="Search players..."
            className="w-full bg-fab-surface border border-fab-border rounded-lg pl-9 pr-3 py-2 text-sm text-fab-text placeholder:text-fab-dim focus:outline-none focus:border-fab-gold/50 transition-colors"
          />
        </div>
      </div>

      {/* ── Category tabs — flat segmented control with active bottom border.
          fab-edge-fade signals hidden overflow; the active pill auto-scrolls
          into view (deep links like ?tab=top8s_worlds used to select a pill
          that sat offscreen with no hint it existed). */}
      <div className="fab-edge-fade mb-3">
        <div ref={categoryStripRef} className="flex gap-1 overflow-x-auto rounded-lg border border-fab-border bg-fab-surface/90 p-1.5 scrollbar-hide">
          {categories.map((cat) => (
            <button
              key={cat.id}
              data-active={activeCategory === cat.id || undefined}
              onClick={() => selectCategory(cat.id)}
              className={`relative rounded-md px-4 py-3 text-sm font-bold whitespace-nowrap transition-colors ${
                activeCategory === cat.id
                  ? "bg-fab-gold/15 text-fab-gold"
                  : "text-fab-muted hover:bg-fab-bg/70 hover:text-fab-text"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Sub-tabs for selected category ── */}
      {activeCategoryObj.tabs.length > 1 && (
        <div className="fab-edge-fade mb-4">
          <div ref={tabStripRef} className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {activeCategoryObj.tabs.map((tabId) => (
              <button
                key={tabId}
                data-active={activeTab === tabId || undefined}
                onClick={() => selectTab(tabId)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
                  activeTab === tabId
                    ? "border-fab-gold/35 bg-fab-gold/15 text-fab-gold"
                    : "border-fab-border bg-fab-surface/85 text-fab-muted hover:text-fab-text"
                }`}
              >
                {tabMap[tabId]?.label || tabId}
                {mySubTabRanks.has(tabId) && (
                  <span className={`ml-1.5 text-[10px] font-bold ${activeTab === tabId ? "text-fab-gold" : "text-fab-dim"}`}>
                    #{mySubTabRanks.get(tabId)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Description + min-matches gate badge ── */}
      {(() => {
        const desc = tabMap[activeTab]?.description || "";
        const minMatchMatch = desc.match(/at least (\d+) matches/i);
        return (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <p className="text-fab-muted text-sm">{desc}</p>
            {minMatchMatch && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-fab-gold/15 text-fab-gold border border-fab-gold/30">
                Min {minMatchMatch[1]} matches
              </span>
            )}
          </div>
        );
      })()}

      {/* ── My Rankings ── */}
      {user && myRanks.length > 0 && !loading && (
        <div className="bg-fab-surface border border-fab-border rounded-lg mb-5 overflow-hidden">
          <button
            onClick={() => {
              setMyRanksOpen((v) => {
                localStorage.setItem("fab-my-ranks-open", String(!v));
                return !v;
              });
            }}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-fab-surface-hover transition-colors"
          >
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-fab-gold" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z" />
              </svg>
              <span className="text-sm font-semibold text-fab-text">My Rankings</span>
              <span className="text-[11px] text-fab-dim">({myRanks.length})</span>
            </div>
            <svg className={`w-4 h-4 text-fab-dim transition-transform ${myRanksOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
          {myRanksOpen && (
            <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {myRanks.map((r) => {
                const stat = myEntry ? getStat(myEntry, r.tab as Tab) : null;
                const style = ({ 1: { bg: "bg-fuchsia-400/15", text: "text-fuchsia-400", medal: "1st" }, 2: { bg: "bg-sky-400/15", text: "text-sky-400", medal: "2nd" }, 3: { bg: "bg-yellow-400/15", text: "text-yellow-400", medal: "3rd" }, 4: { bg: "bg-gray-300/15", text: "text-gray-300", medal: "4th" }, 5: { bg: "bg-amber-600/15", text: "text-amber-600", medal: "5th" }, 6: { bg: "bg-gray-400/10", text: "text-gray-400", medal: "6th" }, 7: { bg: "bg-gray-400/10", text: "text-gray-400", medal: "7th" }, 8: { bg: "bg-gray-400/10", text: "text-gray-400", medal: "8th" } } as Record<number, { bg: string; text: string; medal: string }>)[r.rank];
                return (
                  <button
                    key={r.tab}
                    onClick={(e) => {
                      e.stopPropagation();
                      const cat = categoryForTab(r.tab as Tab);
                      setActiveCategory(cat);
                      setActiveTab(r.tab as Tab);
                      setPage(0);
                      setSearch("");
                    }}
                    className={`flex flex-col items-start gap-0.5 p-2.5 rounded-lg border border-fab-border ${style.bg} hover:border-fab-gold/30 transition-colors text-left`}
                  >
                    <div className="flex items-center gap-1.5 w-full">
                      <svg className={`w-3 h-3 ${style.text} shrink-0`} viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z" />
                      </svg>
                      <span className="text-[11px] text-fab-text font-medium truncate">{r.tabLabel}</span>
                      <span className={`text-[11px] font-bold ${style.text} ml-auto shrink-0`}>{style.medal}</span>
                    </div>
                    {stat && (
                      <span className="text-[10px] text-fab-dim truncate w-full">{stat.value} {stat.sub ? `· ${stat.sub}` : ""}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Loading ── */}
      {(loading || kudosLoading || gamesLoading) && (
        <div className="space-y-2">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="bg-fab-surface border border-fab-border rounded-lg p-4 h-16 animate-pulse" />
          ))}
        </div>
      )}

      {/* ── Load failure (never dress it up as a category empty state) ── */}
      {!loading && lbError && entries.length === 0 && (
        <ErrorState title="Couldn't load the leaderboard" onRetry={reloadLeaderboard} />
      )}

      {/* ── Empty ── */}
      {!loading && !kudosLoading && !gamesLoading && !(lbError && entries.length === 0) && filtered.length === 0 && (
        <div className="text-center py-16 text-fab-dim">
          <p className="text-lg mb-1">
            {isSearching ? "No matches" : "No entries yet"}
          </p>
          <p className="text-sm">
            {isSearching ? `No players matching "${search}" in this category.` : getEmptyMessage(activeTab)}
          </p>
        </div>
      )}

      {!loading && !kudosLoading && !gamesLoading && filtered.length > 0 && (
        <>
          {/* ── Your Rank ── */}
          {myRank && !isSearching && (
            <button
              onClick={() => {
                const myPage = hasPodium && myRank <= 3 ? 0 : Math.floor((hasPodium ? myRank - 4 : myRank - 1) / PAGE_SIZE);
                setPage(myPage);
                setTimeout(() => {
                  const el = document.getElementById(`lb-row-${user?.uid}`);
                  el?.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 100);
              }}
              className="w-full bg-fab-gold/8 border border-fab-gold/20 rounded-lg px-4 py-2.5 mb-5 flex items-center gap-3 hover:border-fab-gold/40 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-fab-gold/15 flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5 text-fab-gold" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <span className="text-sm text-fab-muted">Your rank</span>
              <span className="text-sm font-bold text-fab-gold">#{myRank}</span>
              <span className="text-sm text-fab-muted">in {tabLabel}</span>
              <svg className="w-3.5 h-3.5 text-fab-dim ml-auto group-hover:text-fab-gold transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}

          {/* ── Podium ── */}
          {showPodium && (
            <div className="grid grid-cols-3 gap-3 mb-6">
              {[podium[1], podium[0], podium[2]].map((entry, i) => {
                const place = [2, 1, 3][i];
                const kudosEntry = isKudosGivenTab(activeTab) ? kudosGivenMap.get(entry.userId) : kudosMap.get(entry.userId);
                const gameEntry = gamesMap.get(entry.userId);
                const stat = isGameTab(activeTab) && gameEntry ? getGameStat(gameEntry, activeTab) : (isKudosTab(activeTab) || isKudosGivenTab(activeTab)) && kudosEntry ? getKudosStat(kudosEntry, activeTab) : getStat(entry, activeTab);
                const isCenter = place === 1;
                const podMat: Material = place === 1 ? "mythic" : place === 2 ? "silver" : "gold";
                const podSpec = spec(podMat);
                return (
                  <Link
                    key={entry.userId}
                    href={playerHref(entry.username)}
                    className={`flex flex-col items-center text-center rounded-xl transition-all hover:scale-[1.02] ${
                      isCenter ? "pt-4 pb-5 px-3" : "pt-6 pb-4 px-3 mt-4"
                    } ${
                      place === 1 ? "leaderboard-card-grandmaster"
                      : place === 2 ? "leaderboard-card-diamond"
                      : "leaderboard-card-gold"
                    }`}
                  >
                    {/* Rank crest + place indicator */}
                    <div className="mb-2 flex flex-col items-center gap-1" style={{ lineHeight: 0 }}>
                      <Crest
                        idPrefix={`pod-${entry.userId}`}
                        material={podMat}
                        glyph={place === 1 ? "crown" : "star"}
                        size={isCenter ? 30 : 24}
                      />
                      <span className="text-xs font-bold uppercase tracking-widest" style={{ color: podSpec.mid }}>
                        {place === 1 ? "1st" : place === 2 ? "2nd" : "3rd"}
                      </span>
                    </div>

                    {/* Avatar */}
                    <div className="relative mb-2">
                      {entry.username === SITE_CREATOR && (
                        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 w-5 h-5 text-fab-gold" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M2.5 19h19v3h-19zM22.5 7l-5 4-5.5-7-5.5 7-5-4 2 12h17z" />
                        </svg>
                      )}
                      {entry.photoUrl ? (
                        <img
                          src={entry.photoUrl}
                          alt=""
                          className={`rounded-full border-2 ${isCenter ? "w-16 h-16" : "w-12 h-12"}`}
                          style={{ borderColor: podSpec.mid }}
                        />
                      ) : (
                        <div
                          className={`rounded-full bg-fab-gold/20 flex items-center justify-center text-fab-gold font-bold border-2 ${
                            isCenter ? "w-16 h-16 text-xl" : "w-12 h-12 text-sm"
                          }`}
                          style={{ borderColor: podSpec.mid }}
                        >
                          {entry.displayName.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)}
                        </div>
                      )}
                    </div>

                    {/* Name */}
                    <p className={`font-semibold text-fab-text w-full flex items-center justify-center gap-1 ${isCenter ? "text-sm" : "text-xs"}`}>
                      {entry.teamName && <TeamBadge teamName={entry.teamName} teamIconUrl={entry.teamIconUrl} size="xs" isPrivate={entry.teamVisibility === "private"} isSiteAdmin={isAdmin} />}
                      {entry.leagueName && <LeagueBadge leagueName={entry.leagueName} leagueSlug={entry.leagueSlug} iconUrl={entry.leagueIconUrl} size="xs" />}
                      <span className="min-w-0 truncate">{entry.displayName}</span>
                      <HeroShieldBadge pct={entry.heroCompletionPct ?? 0} />
                    </p>
                    <p className="text-[10px] text-fab-dim truncate w-full">
                      @{entry.username}
                      {!entry.isPublic && <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded bg-fab-dim/10 text-fab-dim">Private</span>}
                    </p>

                    {/* Stat */}
                    <p className={`font-bold mt-2 ${isCenter ? "text-2xl" : "text-lg"} ${stat.color}`}>
                      {stat.value}
                    </p>
                    <p className="text-[10px] text-fab-dim truncate w-full mt-0.5">{stat.sub}</p>

                    {/* Top hero pill */}
                    {entry.topHero && entry.topHero !== "—" && entry.topHero !== "Unknown" && (
                      <span className="mt-2 text-[10px] px-2 py-0.5 rounded-full bg-fab-bg/80 text-fab-muted border border-fab-border/50 truncate max-w-full">
                        {entry.topHero}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}

          {/* ── List ── */}
          <div ref={listRef} className="space-y-1.5">
            {pageEntries.map((entry, i) => {
              const globalRank = isSearching
                ? ranked.indexOf(entry) + 1
                : (hasPodium ? 4 : 1) + page * PAGE_SIZE + i;
              return (
                <LeaderboardRow
                  key={entry.userId}
                  entry={entry}
                  rank={globalRank}
                  tab={activeTab}
                  h2h={h2hMap.get(entry.displayName.toLowerCase())}
                  isMe={entry.userId === user?.uid}
                  kudosEntry={isKudosGivenTab(activeTab) ? kudosGivenMap.get(entry.userId) : kudosMap.get(entry.userId)}
                  gameEntry={gamesMap.get(entry.userId)}
                  isSiteAdmin={isAdmin}
                />
              );
            })}
          </div>

          {/* ── Pagination ── */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-6">
              <button
                disabled={page === 0}
                onClick={() => { setPage((p) => p - 1); listRef.current?.scrollIntoView({ behavior: "smooth" }); }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              <span className="text-sm text-fab-muted">
                {page + 1} / {totalPages}
              </span>
              <button
                disabled={page >= totalPages - 1}
                onClick={() => { setPage((p) => p + 1); listRef.current?.scrollIntoView({ behavior: "smooth" }); }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-fab-surface border border-fab-border text-fab-muted hover:text-fab-text disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Row Component ──

function LeaderboardRow({
  entry,
  rank,
  tab,
  h2h,
  isMe,
  kudosEntry,
  gameEntry,
  isSiteAdmin,
}: {
  entry: LeaderboardEntry;
  rank: number;
  tab: Tab;
  h2h?: OpponentStats;
  isMe?: boolean;
  kudosEntry?: KudosCountsEntry;
  gameEntry?: GameLeaderboardEntry;
  isSiteAdmin?: boolean;
}) {
  const router = useRouter();
  const initials = entry.displayName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const stat = isGameTab(tab) && gameEntry ? getGameStat(gameEntry, tab) : (isKudosTab(tab) || isKudosGivenTab(tab)) && kudosEntry ? getKudosStat(kudosEntry, tab) : getStat(entry, tab);
  const showBar = isRateTab(tab) && stat.rate !== undefined;
  const isCreator = entry.username === SITE_CREATOR;

  const medalColor =
    rank === 1 ? "#7b5fc8" // mythic
    : rank === 2 ? "#7da3bf" // diamond
    : rank === 3 ? "#c2902f" // gold
    : rank === 4 ? "#9aa3b1" // silver
    : rank === 5 ? "#a9712f" // bronze
    : undefined;

  const rankBorder =
    rank === 1 ? "rank-border-grandmaster"
    : rank === 2 ? "rank-border-diamond"
    : rank === 3 ? "rank-border-gold"
    : rank === 4 ? "rank-border-silver"
    : rank === 5 ? "rank-border-bronze"
    : "";

  const cardClass =
    rank === 1 ? "leaderboard-card-grandmaster"
    : rank === 2 ? "leaderboard-card-diamond"
    : rank === 3 ? "leaderboard-card-gold"
    : rank === 4 ? "leaderboard-card-silver"
    : rank === 5 ? "leaderboard-card-bronze"
    : "bg-fab-surface border border-fab-border";

  return (
    <Link
      id={`lb-row-${entry.userId}`}
      href={playerHref(entry.username)}
      className={`flex items-center gap-3 rounded-lg px-4 py-3 hover:border-fab-gold/30 transition-colors ${cardClass} ${isMe ? "ring-1 ring-fab-gold/30" : ""}`}
    >
      {/* Rank */}
      <span
        className={`text-sm font-black w-7 text-center shrink-0 ${medalColor ? "" : "text-fab-dim"}`}
        style={medalColor ? { color: medalColor } : undefined}
      >
        {rank}
      </span>

      {/* Avatar */}
      <div className="relative shrink-0">
        {isCreator && (
          <svg className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 text-fab-gold drop-shadow-[0_0_4px_rgba(201,168,76,0.6)]" viewBox="0 0 24 24" fill="currentColor">
            <path d="M2.5 19h19v3h-19zM22.5 7l-5 4-5.5-7-5.5 7-5-4 2 12h17z" />
          </svg>
        )}
        {entry.photoUrl ? (
          <img src={entry.photoUrl} alt="" className={`w-9 h-9 rounded-full ${rankBorder}`} loading="lazy" />
        ) : (
          <div className={`w-9 h-9 rounded-full bg-fab-gold/20 flex items-center justify-center text-fab-gold text-xs font-bold ${rankBorder}`}>
            {initials}
          </div>
        )}
      </div>

      {/* Name + H2H */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {entry.teamName && <TeamBadge teamName={entry.teamName} teamIconUrl={entry.teamIconUrl} size="xs" isPrivate={entry.teamVisibility === "private"} isSiteAdmin={isSiteAdmin} />}
          {entry.leagueName && <LeagueBadge leagueName={entry.leagueName} leagueSlug={entry.leagueSlug} iconUrl={entry.leagueIconUrl} size="xs" />}
          <p className="font-semibold text-fab-text text-sm truncate">{entry.displayName}</p>
          <HeroShieldBadge pct={entry.heroCompletionPct ?? 0} />
          {entry.topHero && entry.topHero !== "—" && entry.topHero !== "Unknown" && (
            <Tooltip content={entry.topHero} side="top">
              <span className="hidden sm:inline-flex shrink-0 cursor-help">
                <HeroImg name={entry.topHero} size="sm" />
              </span>
            </Tooltip>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className="text-[11px] text-fab-dim">@{entry.username}</p>
          {!entry.isPublic && <span className="text-[9px] px-1.5 py-0.5 rounded bg-fab-dim/10 text-fab-dim">Private</span>}
          {h2h && !isMe && (
            /* Not a <Link>: the whole row is already an anchor, and nested <a>
               is invalid HTML that browsers splice apart. role=link + keydown
               keeps it keyboard-reachable; padding widens the touch target. */
            <span
              role="link"
              tabIndex={0}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const href = `/opponents?q=${encodeURIComponent(entry.displayName)}`;
                // Honor open-in-new-tab gestures the way a real link would.
                if (e.ctrlKey || e.metaKey || e.shiftKey) window.open(href, "_blank", "noopener");
                else router.push(href);
              }}
              onAuxClick={(e) => {
                // Middle-click: without this it fell through to the row link.
                if (e.button === 1) {
                  e.preventDefault();
                  e.stopPropagation();
                  window.open(`/opponents?q=${encodeURIComponent(entry.displayName)}`, "_blank", "noopener");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  router.push(`/opponents?q=${encodeURIComponent(entry.displayName)}`);
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1 text-[10px] px-2 py-1 -my-1 rounded bg-fab-bg border border-fab-border hover:border-fab-gold/30 transition-colors"
              title={`Your record: ${h2h.wins}W ${h2h.losses}L across ${h2h.totalMatches} matches`}
              aria-label={`Head to head vs ${entry.displayName}: ${h2h.wins} wins, ${h2h.losses} losses`}
            >
              <span className="text-fab-muted">H2H</span>
              <span className={h2h.winRate >= 50 ? "text-fab-win font-semibold" : "text-fab-loss font-semibold"}>
                {h2h.wins}-{h2h.losses}{h2h.draws > 0 ? `-${h2h.draws}` : ""}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Stat */}
      <div className="flex items-center gap-2.5 shrink-0">
        {showBar && stat.rate != null && (
          <WinRateRing value={stat.rate} size={32} strokeWidth={3} />
        )}
        <div className={`text-right ${showBar ? "" : "min-w-[80px]"}`}>
          <p className={`text-sm font-bold ${stat.color}`}>{stat.value}</p>
          <p className="text-[10px] text-fab-dim truncate max-w-[120px]">{stat.sub}</p>
        </div>
      </div>
    </Link>
  );
}
