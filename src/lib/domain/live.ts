/**
 * Live-score helpers shared by the polling endpoint and the client.
 */
import type { LeagueCode, Match, MatchScore, MatchStatus, MatchWinner } from "./types";
import { hasStarted } from "./match-status";

/** What can change while a match is in play. Everything else about a fixture never does. */
export interface LiveUpdate {
  id: number;
  status: MatchStatus;
  score: MatchScore;
  winner: MatchWinner;
}

export interface LivePayload {
  matches: LiveUpdate[];
  fetchedAt: string;
  stale: boolean;
}

export function toLiveUpdate(match: Match): LiveUpdate {
  return { id: match.id, status: match.status, score: match.score, winner: match.winner };
}

/** Applies live updates by match id. Returns the input itself when nothing changed. */
export function applyLiveUpdates(matches: readonly Match[], updates: readonly LiveUpdate[]): Match[] {
  const byId = new Map(updates.map((update) => [update.id, update]));
  let changed = false;
  const next = matches.map((match) => {
    const update = byId.get(match.id);
    if (
      !update ||
      (update.status === match.status &&
        update.score.home === match.score.home &&
        update.score.away === match.score.away &&
        update.winner === match.winner)
    ) {
      return match;
    }
    changed = true;
    return { ...match, status: update.status, score: update.score, winner: update.winner };
  });
  return changed ? next : (matches as Match[]);
}

/** Browser-facing route that serves {@link LivePayload} for one matchweek. */
export const LIVE_ENDPOINT_PATH = "/api/matches/live";

/** The URL that serves live updates of one round: a matchday or a knockout stage. */
export function liveEndpointUrl(league: LeagueCode, round: string): string {
  const params = new URLSearchParams({ league });
  if (/^\d+$/.test(round)) {
    params.set("matchday", round);
  } else {
    params.set("stage", round);
  }
  return `${LIVE_ENDPOINT_PATH}?${params.toString()}`;
}

const HALF_TIME_START_MIN = 46;
const HALF_TIME_END_MIN = 63;
const HALF_TIME_LENGTH_MIN = HALF_TIME_END_MIN - HALF_TIME_START_MIN;

/**
 * Estimated minute of play, counted from kickoff. The provider does not send
 * one on this tier, so this is an approximation that assumes a typical
 * half-time break; it is shown with an "about" marker.
 */
export function estimateMinute(utcDate: string, status: MatchStatus, nowMs: number): number | null {
  if (status !== "IN_PLAY") {
    return null;
  }
  const kickoffMs = Date.parse(utcDate);
  if (!Number.isFinite(kickoffMs) || nowMs < kickoffMs) {
    return null;
  }
  const elapsed = Math.floor((nowMs - kickoffMs) / 60_000);
  const minute =
    elapsed < HALF_TIME_START_MIN ? elapsed : elapsed < HALF_TIME_END_MIN ? 45 : elapsed - HALF_TIME_LENGTH_MIN;
  return Math.max(1, Math.min(minute, 90));
}

/**
 * Milliseconds until a not-yet-started match should be re-checked, or null
 * when no kickoff is close. Kickoffs slightly in the past still count for a
 * moment, because the provider flips the status a little after the whistle.
 */
export function kickoffWatchDelayMs(matches: readonly Match[], nowMs: number, windowMs: number): number | null {
  let earliest: number | null = null;
  for (const match of matches) {
    if (hasStarted(match)) {
      continue;
    }
    const kickoffMs = Date.parse(match.utcDate);
    if (!Number.isFinite(kickoffMs)) {
      continue;
    }
    const delay = kickoffMs - nowMs;
    if (delay >= -15_000 && delay <= windowMs && (earliest === null || delay < earliest)) {
      earliest = delay;
    }
  }
  return earliest;
}
