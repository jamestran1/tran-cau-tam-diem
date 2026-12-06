/**
 * Which matchweek a visitor should land on, and how fixtures group into days.
 * Pure functions over the season's fixtures.
 */
import { formatKickoff } from "./time";
import { isFinished, isLive, isPastKickoff } from "./match-status";
import type { Match } from "./types";

type MatchdayFact = Pick<Match, "matchday" | "utcDate" | "status">;

function matchdays(matches: readonly MatchdayFact[]): number[] {
  return [...new Set(matches.map((match) => match.matchday).filter((value): value is number => value !== null))].sort(
    (a, b) => a - b,
  );
}

function kickoffMs(match: MatchdayFact): number {
  return Date.parse(match.utcDate);
}

/**
 * The matchweek to show when the visitor has not picked one: the league's
 * current or nearest upcoming matchweek.
 *
 * 1. A matchweek with a match in play wins — including one that has kicked
 *    off by the clock while the provider still lists it as not started.
 * 2. Otherwise the matchday the provider reports as current, if it still has
 *    matches to come.
 * 3. Otherwise the earliest matchweek with matches to come.
 * 4. Otherwise (season over) the most recently started matchweek.
 */
export function currentMatchday(
  matches: readonly MatchdayFact[],
  nowMs: number,
  reported: number | null = null,
): number | null {
  const known = matchdays(matches);
  if (known.length === 0) {
    return null;
  }

  const live = matches.find((match) => isLive(match) || isPastKickoff(match, nowMs))?.matchday;
  if (live !== undefined && live !== null) {
    return live;
  }

  const hasUpcoming = (matchday: number) =>
    matches.some((match) => match.matchday === matchday && !isFinished(match) && kickoffMs(match) >= nowMs);

  if (reported !== null && known.includes(reported) && hasUpcoming(reported)) {
    return reported;
  }

  const earliestUpcoming = known.find(hasUpcoming);
  if (earliestUpcoming !== undefined) {
    return earliestUpcoming;
  }

  let latest: { matchday: number; kickoff: number } | null = null;
  for (const match of matches) {
    const kickoff = kickoffMs(match);
    if (match.matchday !== null && kickoff <= nowMs && (latest === null || kickoff > latest.kickoff)) {
      latest = { matchday: match.matchday, kickoff };
    }
  }
  return latest?.matchday ?? known[known.length - 1] ?? null;
}

/** Matchweeks that have at least one published fixture, ascending. */
export function matchdaysWithFixtures(matches: readonly MatchdayFact[]): number[] {
  return matchdays(matches);
}

/** The fixtures of one matchweek, in kickoff order. */
export function fixturesOf(matches: readonly Match[], matchday: number): Match[] {
  return matches.filter((match) => match.matchday === matchday);
}

export interface MatchDay {
  /** Vietnam date as `YYYY-MM-DD`. */
  dateKey: string;
  /** e.g. `Thứ 7, 05/12`. */
  label: string;
  matches: Match[];
}

/** Groups fixtures by their Vietnam date, oldest first. Undated fixtures sink to the end. */
export function groupByVietnamDay(matches: readonly Match[], league: Match["league"]): MatchDay[] {
  const days = new Map<string, MatchDay>();
  const undated: Match[] = [];
  const sorted = [...matches].sort((a, b) => Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id);

  for (const match of sorted) {
    const kickoff = formatKickoff(match.utcDate, league);
    if (!kickoff) {
      undated.push(match);
      continue;
    }
    const day = days.get(kickoff.dateKey) ?? { dateKey: kickoff.dateKey, label: kickoff.date, matches: [] };
    day.matches.push(match);
    days.set(kickoff.dateKey, day);
  }

  const grouped = [...days.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (undated.length > 0) {
    grouped.push({ dateKey: "", label: "Chưa xác định thời gian", matches: undated });
  }
  return grouped;
}
