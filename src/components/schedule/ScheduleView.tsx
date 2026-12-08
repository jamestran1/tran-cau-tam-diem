import { connection } from "next/server";
import { LoadError, StaleNotice } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { LiveMatchList } from "./LiveMatchList";
import { MatchweekNav } from "./MatchweekNav";
import { LEAGUES } from "@/lib/domain/leagues";
import { currentRound, fixturesOfRound, matchdayOfRound, roundOptions, type RoundOption } from "@/lib/domain/matchweek";
import type { LeagueCode, Match } from "@/lib/domain/types";
import { getKnockoutFixtures, getMatchweekFixtures, getSeason, isCompetitionAvailable } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export interface ScheduleViewProps {
  league: LeagueCode;
  /** `null` shows the competition's current round. A matchday key (`"6"`) or a knockout stage. */
  round: string | null;
}

/**
 * The fixtures of one round. Resolves the default round, prefers the fresh
 * matchday listing for league-phase rounds and degrades to the season listing
 * when that fails, so a provider outage shows older fixtures with a notice
 * instead of an error. A knockout round is cut from the season listing, which
 * the provider has no per-stage listing of.
 */
export async function ScheduleView({ league, round }: ScheduleViewProps) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const now = nowMs();
  const definition = LEAGUES[league];
  const season = await load(getSeason(league));
  const current = season.ok ? currentRound(season.data.matches, now, season.data.league.currentMatchday, definition) : null;
  const selected = round ?? current ?? "1";
  const matchday = matchdayOfRound(selected);

  if (matchday !== null) {
    // A league-phase matchday: the fresh matchday listing first, the season listing as the fallback.
    const listing = await load(getMatchweekFixtures(league, matchday));
    if (listing.ok) {
      return (
        <ScheduleContent
          league={league}
          round={selected}
          current={current}
          matches={listing.data}
          fetchedAt={listing.fetchedAt}
          stale={listing.stale}
          rounds={roundOptions(season.ok ? season.data.matches : listing.data, definition)}
          emblemUrl={season.ok ? season.data.league.emblemUrl : null}
          renderedAt={now}
        />
      );
    }
    if (season.ok) {
      return (
        <ScheduleContent
          league={league}
          round={selected}
          current={current}
          matches={fixturesOfRound(season.data.matches, selected)}
          fetchedAt={season.fetchedAt}
          stale
          rounds={roundOptions(season.data.matches, definition)}
          emblemUrl={season.data.league.emblemUrl}
          renderedAt={now}
        />
      );
    }
    return <LoadError reason={listing.reason} />;
  }

  // A knockout round: cut from the season listing, the only place the provider lists it.
  if (!season.ok) {
    return <LoadError reason={season.reason} />;
  }
  const listing = await load(getKnockoutFixtures(league, selected));
  if (!listing.ok) {
    return <LoadError reason={listing.reason} />;
  }
  return (
    <ScheduleContent
      league={league}
      round={selected}
      current={current}
      matches={listing.data}
      fetchedAt={listing.fetchedAt}
      stale={listing.stale}
      rounds={roundOptions(season.data.matches, definition)}
      emblemUrl={season.data.league.emblemUrl}
      renderedAt={now}
    />
  );
}

interface ScheduleContentProps {
  league: LeagueCode;
  round: string;
  current: string | null;
  matches: Match[];
  /** When the shown fixtures were last fetched from the provider. */
  fetchedAt: string;
  stale: boolean;
  rounds: readonly RoundOption[];
  emblemUrl: string | null;
  /** Request-time clock, handed to the client so both render the same minute estimates. */
  renderedAt: number;
}

function ScheduleContent({ league, round, current, matches, fetchedAt, stale, rounds, emblemUrl, renderedAt }: ScheduleContentProps) {
  const definition = LEAGUES[league];
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-bold sm:text-2xl">Lịch trận {definition.nameVi}</h1>
        <MatchweekNav league={league} section="schedule" round={round} rounds={rounds} current={current} />
      </header>
      {stale && <StaleNotice fetchedAt={fetchedAt} />}
      <LiveMatchList
        key={`${league}:${round}:${fetchedAt}`}
        league={league}
        round={round}
        matches={matches}
        emblemUrl={emblemUrl}
        renderedAt={renderedAt}
      />
      <p className="text-xs text-muted">
        Mọi giờ đều theo giờ Việt Nam (UTC+7). “+1 ngày” nghĩa là trận đá sang ngày hôm sau so với ngày diễn ra tại
        nước chủ nhà.
      </p>
    </div>
  );
}
