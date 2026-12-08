"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyLiveUpdates, kickoffWatchDelayMs, liveEndpointUrl, type LivePayload } from "@/lib/domain/live";
import { isLive, isPastKickoff } from "@/lib/domain/match-status";
import type { LeagueCode, Match } from "@/lib/domain/types";

/** How often scores are refreshed while a match is in play (design decision D5). */
export const LIVE_POLL_INTERVAL_MS = 30_000;
/** A match kicking off within this window is picked up without a reload. */
export const KICKOFF_WATCH_WINDOW_MS = 60 * 60_000;
/** Extra wait after a kickoff so the provider has flipped the status. */
export const KICKOFF_SETTLE_MS = 2_000;
/** How soon after mounting the browser's clock takes over from the server's. */
const CLOCK_SETTLE_MS = 1_000;
/** How often the estimated minute of play is recomputed. */
const CLOCK_TICK_MS = 30_000;

export interface UseLiveMatchesOptions {
  league: LeagueCode;
  /** The round being watched: a matchday key (`"6"`) or a knockout stage. */
  round: string;
  /** Fixtures as rendered on the server. */
  initialMatches: Match[];
  fetchImpl?: typeof fetch;
  now?: () => number;
  intervalMs?: number;
}

export interface LiveMatchesState {
  matches: Match[];
  /** `fetchedAt` of the latest successful poll. */
  lastUpdated: string | null;
  /** The latest poll failed; the scores shown are the last known ones. */
  failed: boolean;
  /** The latest poll was answered from the server's cache because the provider is behind: the scores may lag. */
  stale: boolean;
  /** True while the list is being polled: a match is in play or has just kicked off. */
  polling: boolean;
}

/**
 * Keeps the scores of one matchweek current.
 *
 * Polls `/api/matches/live` every 30 seconds only while at least one match in
 * view is in play, and stops as soon as none is. A single check is also made
 * when a not-yet-started match kicks off, so the list turns "live" on its own.
 *
 * A match that is past its kickoff time but still listed as not started counts
 * as in play: the provider reports the start a little late, and the list must
 * not freeze on "not started" for the whole match.
 */
export function useLiveMatches({
  league,
  round,
  initialMatches,
  fetchImpl = fetch,
  now = Date.now,
  intervalMs = LIVE_POLL_INTERVAL_MS,
}: UseLiveMatchesOptions): LiveMatchesState {
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);

  const clock = now();
  const live = matches.some((match) => isLive(match) || isPastKickoff(match, clock));
  const kickoffDelay = live ? null : kickoffWatchDelayMs(matches, clock, KICKOFF_WATCH_WINDOW_MS);

  const poll = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    try {
      const response = await fetchImpl(liveEndpointUrl(league, round), { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`live endpoint responded ${response.status}`);
      }
      const payload = (await response.json()) as LivePayload;
      setMatches((previous) => applyLiveUpdates(previous, payload.matches));
      setLastUpdated(payload.fetchedAt);
      setStale(payload.stale);
      setFailed(false);
    } catch {
      // Keep showing the last known scores; the badge tells the reader they may lag.
      setFailed(true);
    } finally {
      inFlight.current = false;
    }
  }, [league, round, fetchImpl]);

  useEffect(() => {
    if (live) {
      const timer = setInterval(() => {
        if (document.visibilityState === "visible") {
          void poll();
        }
      }, intervalMs);
      const onVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          void poll();
        }
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    }
    if (kickoffDelay !== null) {
      const timer = setTimeout(() => {
        void poll();
      }, Math.max(kickoffDelay, 0) + KICKOFF_SETTLE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [live, kickoffDelay, intervalMs, poll]);

  return { matches, lastUpdated, failed, stale, polling: live };
}

/**
 * The clock used to estimate minutes of play. Equals the server's clock for
 * the first paint, so server and client render identical HTML, then follows
 * the browser's clock.
 */
export function useTickingClock(renderedAt: number, active: boolean): number {
  const [clientNow, setClientNow] = useState<number | null>(null);

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    // Deferred past hydration on purpose: an update inside the effect body
    // would differ from the server-rendered markup.
    const update = () => setClientNow(Date.now());
    const first = setTimeout(update, CLOCK_SETTLE_MS);
    const timer = setInterval(update, CLOCK_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);

  return clientNow ?? renderedAt;
}
