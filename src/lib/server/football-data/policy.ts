/**
 * Cache policy for provider data (design decision D4). Pure, so the lifetimes
 * can be unit-tested without touching the network or the environment.
 */
import type { Match } from "@/lib/domain/types";
import { hasStarted, isLive, isPastKickoff } from "@/lib/domain/match-status";

/** Cache lifetimes, in milliseconds. */
export const TTL_MS = {
  standings: 5 * 60_000,
  fixtures: 5 * 60_000,
  liveFixtures: 45_000,
  scorers: 60 * 60_000,
  clubProfile: 24 * 60 * 60_000,
  /** Whether the API plan includes a competition only changes with billing. */
  availability: 24 * 60 * 60_000,
  /**
   * Auxiliary domestic tables for Champions League hotness. Positions move
   * slowly, and the free tier's 10 req/min budget is spent on the matches and
   * tables users are looking at, so an hour is the right lifetime here.
   */
  auxiliaryStandings: 60 * 60_000,
} as const;

/** The free tier returns the top 10 scorers unless a larger limit is asked for. */
export const SCORERS_LIMIT = 200;

/** Shortest lifetime of a non-live fixture set, so a kickoff is never missed by more than this. */
const MIN_FIXTURES_TTL_MS = 5_000;

/**
 * Fixtures stay fresh for 45 s while a match is in play, otherwise 5 min — cut
 * short at the next kickoff so a match cannot kick off against a cached
 * "not started" status.
 *
 * A match that is past its kickoff but not yet reported as started counts as
 * in play: the snapshot holding it may be the provider's stale pre-match copy.
 */
export function fixturesTtlMs(
  matches: readonly Pick<Match, "status" | "utcDate">[],
  fetchedAtMs: number,
): number {
  if (matches.some((match) => isLive(match) || isPastKickoff(match, fetchedAtMs))) {
    return TTL_MS.liveFixtures;
  }
  const upcoming = matches
    .filter((match) => !hasStarted(match))
    .map((match) => Date.parse(match.utcDate))
    .filter((time) => Number.isFinite(time) && time > fetchedAtMs);
  if (upcoming.length > 0) {
    return Math.min(TTL_MS.fixtures, Math.max(Math.min(...upcoming) - fetchedAtMs, MIN_FIXTURES_TTL_MS));
  }
  return TTL_MS.fixtures;
}
