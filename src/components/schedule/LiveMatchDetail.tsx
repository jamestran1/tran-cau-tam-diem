"use client";

import { useLiveMatches, useTickingClock } from "@/lib/client/use-live-matches";
import { LiveUpdateNote } from "./LiveUpdateNote";
import { MatchDetailView, type MatchDetailViewProps } from "./MatchDetailView";
import { roundKeyOf } from "@/lib/domain/matchweek";

export interface LiveMatchDetailProps extends Omit<MatchDetailViewProps, "now"> {
  /** Server clock when the page was rendered; keeps the first paint identical on server and client. */
  renderedAt: number;
}

/**
 * The match detail view with a live score. It polls `/api/matches/live` for
 * the match's round, but only while this match is in play or has just kicked
 * off, so a finished or distant fixture costs no requests.
 */
export function LiveMatchDetail(props: LiveMatchDetailProps) {
  const { match, renderedAt } = props;
  const round = roundKeyOf(match);
  if (round === null) {
    // Nothing to poll for: a fixture the provider has not placed in a round yet.
    return <MatchDetailView {...props} now={renderedAt} />;
  }
  return <PolledMatchDetail {...props} round={round} />;
}

interface PolledMatchDetailProps extends LiveMatchDetailProps {
  round: string;
}

function PolledMatchDetail({ match, renderedAt, round, ...rest }: PolledMatchDetailProps) {
  const { matches, lastUpdated, failed, stale, polling } = useLiveMatches({
    league: rest.league,
    round,
    initialMatches: [match],
  });
  const now = useTickingClock(renderedAt, polling);

  return (
    <MatchDetailView
      match={matches[0]}
      {...rest}
      now={now}
      notice={<LiveUpdateNote polling={polling} lastUpdated={lastUpdated} failed={failed} stale={stale} />}
    />
  );
}
