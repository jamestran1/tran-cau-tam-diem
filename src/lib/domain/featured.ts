/**
 * Which matches the homepage's featured strip shows.
 *
 * Pure selection: live matches first (earliest kickoff first), then the
 * hottest fixtures kicking off inside a window, each scored against its own
 * competition's table. Deterministic — the same inputs always give the same
 * strip, in the same order.
 */
import { scoreMatch, type HotnessBreakdown, type HotnessContext } from "./hotness";
import { LEAGUES } from "./leagues";
import { hasStarted, isLive, isOffSchedule, isPastKickoff } from "./match-status";
import type { LeagueCode, Match, Standing } from "./types";

/** How far ahead a not-yet-started match still counts as featured. */
export const FEATURED_WINDOW_MS = 48 * 60 * 60_000;

/** The strip's maximum number of entries; live matches are never cut by it. */
export const FEATURED_MAX = 8;

export interface FeaturedMatch {
  league: LeagueCode;
  match: Match;
  hotness: HotnessBreakdown;
}

/** One competition's contribution: its fixtures and the table to judge them by. */
export interface FeaturedCandidate {
  league: LeagueCode;
  matches: readonly Match[];
  table: readonly Standing[];
}

export interface FeaturedSelection {
  entries: FeaturedMatch[];
  /** True when the window held nothing and the strip fell back to the nearest kickoffs. */
  beyondWindow: boolean;
}

interface ScoredEntry extends FeaturedMatch {
  kickoff: number;
}

/** Registry display order, as a number for tie-breaking. */
const LEAGUE_LIST_INDEX: Readonly<Record<LeagueCode, number>> = { PL: 0, SA: 1, CL: 2 };

function kickoffOf(match: Match): number {
  return Date.parse(match.utcDate);
}

/** Hottest first, then the earlier kickoff, then the registry's display order, then the match id. */
function byHotness(a: ScoredEntry, b: ScoredEntry): number {
  return (
    b.hotness.score - a.hotness.score ||
    a.kickoff - b.kickoff ||
    LEAGUE_LIST_INDEX[a.league] - LEAGUE_LIST_INDEX[b.league] ||
    a.match.id - b.match.id
  );
}

/**
 * The featured strip. Live matches lead in kickoff order; the remaining slots
 * (up to {@link FEATURED_MAX} entries in total) go to the hottest fixtures
 * kicking off within the window, each scored against its own competition's
 * table and the enriched cross-competition factors (league stature, pedigree,
 * rivalry, domestic standings through `options.context`). When nothing is live
 * or upcoming that soon, the nearest kickoffs fill the strip and the page says
 * they are beyond the window — an empty strip would defeat its purpose.
 */
export function selectFeatured(
  candidates: readonly FeaturedCandidate[],
  nowMs: number,
  options: { windowMs?: number; max?: number; context?: HotnessContext } = {},
): FeaturedSelection {
  const windowMs = options.windowMs ?? FEATURED_WINDOW_MS;
  const max = options.max ?? FEATURED_MAX;
  // Domestic standings for cup matches whose clubs play in other leagues; a match without one renormalizes.
  const context: HotnessContext = options.context ?? new Map();

  const live: ScoredEntry[] = [];
  const upcoming: ScoredEntry[] = [];

  for (const candidate of candidates) {
    const profile = LEAGUES[candidate.league].hotnessProfile;
    for (const match of candidate.matches) {
      if (isOffSchedule(match)) {
        // A postponed or cancelled match has no kickoff worth showing.
        continue;
      }
      if (isLive(match) || isPastKickoff(match, nowMs)) {
        live.push({ league: candidate.league, match, hotness: scoreMatch(match, candidate.table, profile, context), kickoff: kickoffOf(match) });
        continue;
      }
      if (hasStarted(match)) {
        // A finished match is history, not a fixture to watch.
        continue;
      }
      const kickoff = kickoffOf(match);
      if (Number.isFinite(kickoff) && kickoff > nowMs && kickoff <= nowMs + windowMs) {
        upcoming.push({ league: candidate.league, match, hotness: scoreMatch(match, candidate.table, profile, context), kickoff });
      }
    }
  }

  live.sort((a, b) => a.kickoff - b.kickoff || LEAGUE_LIST_INDEX[a.league] - LEAGUE_LIST_INDEX[b.league] || a.match.id - b.match.id);

  if (live.length > 0 || upcoming.length > 0) {
    const fill = Math.max(0, max - live.length);
    const entries = [...live, ...[...upcoming].sort(byHotness).slice(0, fill)];
    return { entries: entries.map(stripScore), beyondWindow: false };
  }

  // Nothing within the window: the nearest kickoffs, in kickoff order.
  const nearest: ScoredEntry[] = [];
  for (const candidate of candidates) {
    const profile = LEAGUES[candidate.league].hotnessProfile;
    for (const match of candidate.matches) {
      if (isOffSchedule(match) || hasStarted(match)) {
        continue;
      }
      const kickoff = kickoffOf(match);
      if (Number.isFinite(kickoff) && kickoff > nowMs) {
        nearest.push({ league: candidate.league, match, hotness: scoreMatch(match, candidate.table, profile, context), kickoff });
      }
    }
  }
  nearest.sort((a, b) => a.kickoff - b.kickoff || LEAGUE_LIST_INDEX[a.league] - LEAGUE_LIST_INDEX[b.league] || a.match.id - b.match.id);
  return { entries: nearest.slice(0, max).map(stripScore), beyondWindow: nearest.length > 0 };
}

function stripScore(entry: ScoredEntry): FeaturedMatch {
  return { league: entry.league, match: entry.match, hotness: entry.hotness };
}
