"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyLiveUpdates, kickoffWatchDelayMs, type LivePayload } from "@/lib/domain/live";
import { isLive, isPastKickoff } from "@/lib/domain/match-status";
import type { Match } from "@/lib/domain/types";
import { KICKOFF_SETTLE_MS, KICKOFF_WATCH_WINDOW_MS, LIVE_POLL_INTERVAL_MS } from "./use-live-matches";

/** Browser-facing route that serves every live match across the covered competitions. */
export const FEATURED_LIVE_ENDPOINT_PATH = "/api/matches/live/featured";

export interface UseFeaturedLiveOptions {
  /** The strip's fixtures as rendered on the server. */
  initialMatches: Match[];
  fetchImpl?: typeof fetch;
  now?: () => number;
  intervalMs?: number;
}

export interface FeaturedLiveState {
  matches: Match[];
  /** `fetchedAt` of the latest successful poll. */
  lastUpdated: string | null;
  /** The latest poll failed; the scores shown are the last known ones. */
  failed: boolean;
  /** The latest poll was answered partly from cache; some scores may lag. */
  stale: boolean;
  /** True while the strip is being polled: a featured match is in play or has just kicked off. */
  polling: boolean;
}

/**
 * Keeps the featured strip's scores current, across every competition at once.
 *
 * Polls `/api/matches/live/featured` every 30 seconds only while at least one
 * featured match is in play, and stops as soon as none is. A single check is
 * also made when a not-yet-started featured match kicks off, so the strip
 * turns "live" on its own.
 */
export function useFeaturedLive({
  initialMatches,
  fetchImpl = fetch,
  now = Date.now,
  intervalMs = LIVE_POLL_INTERVAL_MS,
}: UseFeaturedLiveOptions): FeaturedLiveState {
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
      const response = await fetchImpl(FEATURED_LIVE_ENDPOINT_PATH, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`featured live endpoint responded ${response.status}`);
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
  }, [fetchImpl]);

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
