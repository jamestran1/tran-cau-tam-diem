"use client";

import { useLiveMatches, useTickingClock } from "@/lib/client/use-live-matches";
import { LiveUpdateNote } from "./LiveUpdateNote";
import { MatchList, type MatchListProps } from "./MatchList";

export interface LiveMatchListProps extends Omit<MatchListProps, "now"> {
  /** The round being shown: a matchday key (`"6"`) or a knockout stage. */
  round: string;
  /** Server clock when the fixtures were rendered; keeps the first paint identical on server and client. */
  renderedAt: number;
}

/**
 * The round's fixtures with live scores. Polls only while a match in view
 * is in play. Remounted whenever fresher server data arrives (the `key`), so
 * a manual retry or refresh replaces the shown fixtures.
 */
export function LiveMatchList({ league, round, matches, emblemUrl, renderedAt }: LiveMatchListProps) {
  const { matches: current, lastUpdated, failed, stale, polling } = useLiveMatches({ league, round, initialMatches: matches });
  const now = useTickingClock(renderedAt, polling);

  return (
    <div className="flex flex-col gap-3">
      <LiveUpdateNote polling={polling} lastUpdated={lastUpdated} failed={failed} stale={stale} />
      <MatchList matches={current} league={league} emblemUrl={emblemUrl} now={now} />
    </div>
  );
}
