/**
 * Which matchweek a visitor should land on, and how fixtures group into days.
 * Pure functions over the season's fixtures.
 */
import { formatKickoff } from "./time";
import { isFinished, isLive, isPastKickoff } from "./match-status";
import type { LeagueDefinition } from "./leagues";
import { knockoutRoundByStage } from "./leagues";
import type { Match } from "./types";

type MatchdayFact = Pick<Match, "matchday" | "utcDate" | "status">;

/** Everything that says which round a match belongs to. */
type RoundFact = Pick<Match, "matchday" | "stage" | "utcDate" | "status">;

/**
 * The key of the round a match belongs to: its knockout stage when it has one,
 * else its matchday. League-phase matches carry `LEAGUE_STAGE`, which is not a
 * round of its own, so it falls through to the matchday. A match with neither
 * has no key and belongs to no round.
 */
export function roundKeyOf(match: RoundFact): string | null {
  if (match.stage && match.stage !== "LEAGUE_STAGE") {
    return match.stage;
  }
  return match.matchday !== null ? String(match.matchday) : null;
}

/** A round as the matchweek picker lists it. */
export interface RoundOption {
  /** Matchday number as a string (`"6"`) or a knockout stage (`"QUARTER_FINALS"`). */
  key: string;
  /** Vietnamese round name, e.g. `Vòng 6`, `Tứ kết`. */
  label: string;
  /** Whether the provider has published at least one fixture of this round. */
  hasFixtures: boolean;
}

/** The round's display name: a registry label for a knockout stage, `Vòng {n}` for a matchday. */
export function roundLabel(key: string, definition: LeagueDefinition): string {
  if (matchdayOfRound(key) !== null) {
    return `Vòng ${key}`;
  }
  return knockoutRoundByStage(definition.code, key)?.label ?? "Vòng knockout";
}

/**
 * Every round of a competition: all league-phase matchdays (published or not,
 * so a coming round can be browsed), then each knockout round the provider has
 * published fixtures for, in the registry's playing order. A stage the registry
 * does not name still gets an entry, so no published match is invisible.
 */
export function roundOptions(matches: readonly RoundFact[], definition: LeagueDefinition): RoundOption[] {
  const played = new Set(matches.map(roundKeyOf).filter((key): key is string => key !== null));

  const options: RoundOption[] = Array.from({ length: definition.matchdayCount }, (_, index) => {
    const key = String(index + 1);
    return { key, label: `Vòng ${key}`, hasFixtures: played.has(key) };
  });

  const named = new Set(options.map((option) => option.key));
  for (const round of definition.knockoutRounds) {
    if (played.has(round.stage)) {
      options.push({ key: round.stage, label: round.label, hasFixtures: true });
      named.add(round.stage);
    }
  }
  for (const key of played) {
    if (!named.has(key)) {
      options.push({ key, label: roundLabel(key, definition), hasFixtures: true });
    }
  }
  return options;
}

/** The fixtures of one round, in kickoff order. */
export function fixturesOfRound(matches: readonly Match[], key: string): Match[] {
  return matches.filter((match) => roundKeyOf(match) === key);
}

/** True when a round key is a league-phase matchday, and that matchday as a number. */
export function matchdayOfRound(key: string): number | null {
  return /^\d+$/.test(key) ? Number(key) : null;
}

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

/**
 * The round to show when the visitor has not picked one, for any competition:
 *
 * 1. A round with a match in play wins — league phase or knockout, including a
 *    match that has kicked off by the clock while the provider still lists it
 *    as not started.
 * 2. Otherwise the matchday the provider reports as current, if it still has
 *    matches to come.
 * 3. Otherwise the round of the earliest fixture still to come — for a cup
 *    between its league phase and its knockouts there is none, so:
 * 4. The round of the latest kickoff (the season, or the league phase, is over).
 *
 * Leagues without knockout rounds keep the answers of `currentMatchday`.
 */
export function currentRound(
  matches: readonly Match[],
  nowMs: number,
  reported: number | null,
  definition: LeagueDefinition,
): string | null {
  if (definition.knockoutRounds.length === 0) {
    const matchday = currentMatchday(matches, nowMs, reported);
    return matchday === null ? null : String(matchday);
  }
  if (matches.length === 0) {
    return null;
  }

  const live = matches.find((match) => isLive(match) || isPastKickoff(match, nowMs));
  if (live) {
    return roundKeyOf(live);
  }

  const hasCome = (match: Match) => !isFinished(match) && Date.parse(match.utcDate) >= nowMs;
  if (reported !== null && matches.some((match) => hasCome(match) && roundKeyOf(match) === String(reported))) {
    return String(reported);
  }
  const earliest = [...matches].filter(hasCome).sort(byKickoff)[0];
  if (earliest !== undefined) {
    return roundKeyOf(earliest);
  }

  const latest = [...matches].sort((a, b) => byKickoff(b, a))[0];
  return roundKeyOf(latest);
}

function byKickoff(a: Match, b: Match): number {
  return Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id;
}

/**
 * Labels the two matches of a two-legged knockout tie "Lượt 1" and "Lượt 2"
 * (earlier kickoff first), by match id. A pair met only once, or three times,
 * gets no label.
 */
export function legLabels(matches: readonly Match[]): ReadonlyMap<number, string> {
  const labels = new Map<number, string>();
  const ties = new Map<string, Match[]>();
  for (const match of matches) {
    if (match.stage === null || match.stage === "LEAGUE_STAGE") {
      continue;
    }
    const key = `${Math.min(match.home.id, match.away.id)}:${Math.max(match.home.id, match.away.id)}`;
    const legs = ties.get(key) ?? [];
    legs.push(match);
    ties.set(key, legs);
  }
  for (const legs of ties.values()) {
    if (legs.length !== 2) {
      continue;
    }
    const [first, second] = [...legs].sort(byKickoff);
    labels.set(first.id, "Lượt 1");
    labels.set(second.id, "Lượt 2");
  }
  return labels;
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
