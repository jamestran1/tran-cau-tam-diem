/**
 * Reconciling fixture snapshots.
 *
 * The provider serves its listings from several cache nodes, and one of them
 * occasionally answers with the schedule as it stood before the round started.
 * A match never un-plays itself, so whenever two snapshots disagree the one
 * that is further along — or, at the same stage, more recently updated — wins.
 */
import { KICKOFF_GRACE_MS, hasStarted, isOffSchedule } from "./match-status";
import type { Match, MatchStatus } from "./types";

type KickoffFact = Pick<Match, "status" | "utcDate">;

/**
 * True when a snapshot cannot describe the present: a match that should have
 * ended long ago is still listed as not started. Only a stale copy of the
 * schedule looks like this, never a live one.
 */
export function contradictsClock(matches: readonly KickoffFact[], nowMs: number): boolean {
  return matches.some((match) => {
    if (hasStarted(match) || isOffSchedule(match)) {
      return false;
    }
    const kickoffMs = Date.parse(match.utcDate);
    return Number.isFinite(kickoffMs) && nowMs - kickoffMs >= KICKOFF_GRACE_MS;
  });
}

/** True when `fresh` is behind `previous`, i.e. the source served an older copy than the one already held. */
export function isBehindSnapshot(fresh: readonly Match[], previous: readonly Match[] | undefined): boolean {
  if (!previous || previous.length === 0) {
    return false;
  }
  return reconcileMatches(fresh, previous).some((match, index) => match !== fresh[index]);
}

/** How far a match has progressed. Higher is further; equal levels are settled by `lastUpdated`. */
const PROGRESS_LEVEL: Record<MatchStatus, number> = {
  SCHEDULED: 0,
  TIMED: 0,
  TBD: 0,
  UNKNOWN: 0,
  IN_PLAY: 1,
  PAUSED: 1,
  POSTPONED: 1,
  SUSPENDED: 1,
  FINISHED: 2,
  AWARDED: 2,
  WINNER: 2,
  CANCELLED: 2,
};

export function matchProgressLevel(status: MatchStatus): number {
  return PROGRESS_LEVEL[status];
}

function updatedAt(match: Match): number | null {
  const ms = Date.parse(match.lastUpdated ?? "");
  return Number.isFinite(ms) ? ms : null;
}

/** True when `candidate` describes a later state of the same match than `current`. */
export function isLaterState(candidate: Match, current: Match): boolean {
  const candidateLevel = PROGRESS_LEVEL[candidate.status];
  const currentLevel = PROGRESS_LEVEL[current.status];
  if (candidateLevel !== currentLevel) {
    return candidateLevel > currentLevel;
  }
  const candidateAt = updatedAt(candidate);
  const currentAt = updatedAt(current);
  return candidateAt !== null && (currentAt === null || candidateAt > currentAt);
}

/** The mutable outcome of a match: everything a newer snapshot may change. */
function outcomeOf(match: Match): Pick<Match, "utcDate" | "status" | "lastUpdated" | "score" | "halfTimeScore" | "winner"> {
  const { utcDate, status, lastUpdated, score, halfTimeScore, winner } = match;
  return { utcDate, status, lastUpdated, score, halfTimeScore, winner };
}

/**
 * Merges two snapshots of the same fixtures. `fresh` is the primary source;
 * a match from `fallback` replaces it only when {@link isLaterState} says so.
 * Matches that appear in just one snapshot are kept as they are.
 */
export function reconcileMatches(fresh: readonly Match[], fallback: readonly Match[]): Match[] {
  if (fallback.length === 0) {
    return [...fresh];
  }
  const byId = new Map(fallback.map((match) => [match.id, match]));
  return fresh.map((match) => {
    const other = byId.get(match.id);
    return other && isLaterState(other, match) ? { ...match, ...outcomeOf(other) } : match;
  });
}

/** Cache hook: never lets a refresh move a match backwards compared with the value it replaces. */
export function reconcileWithPrevious(previous: Match[] | undefined, next: Match[]): Match[] {
  return reconcileMatches(next, previous ?? []);
}
