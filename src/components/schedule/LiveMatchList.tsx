"use client";

import { useLiveMatches, useTickingClock } from "@/lib/client/use-live-matches";
import { LiveUpdateNote } from "./LiveUpdateNote";
import { MatchList, type MatchListProps } from "./MatchList";

export interface LiveMatchListProps extends Omit<MatchListProps, "now"> {
  matchday: number;
  /** Server clock when the fixtures were rendered; keeps the first paint identical on server and client. */
  renderedAt: number;
}

/**
 * The matchweek's fixtures with live scores. Polls only while a match in view
 * is in play. Remounted whenever fresher server data arrives (the `key`), so
 * a manual retry or refresh replaces the shown fixtures.
 */
export function LiveMatchList({ league, matchday, matches, emblemUrl, renderedAt }: LiveMatchListProps) {
  const { matches: current, lastUpdated, failed, stale, polling } = useLiveMatches({ league, matchday, initialMatches: matches });
  const now = useTickingClock(renderedAt, polling);

  return (
    <div className="flex flex-col gap-3">
      <LiveUpdateNote polling={polling} lastUpdated={lastUpdated} failed={failed} stale={stale} />
      <MatchList matches={current} league={league} emblemUrl={emblemUrl} now={now} />
    </div>
  );
}
