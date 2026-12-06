import { connection } from "next/server";
import { LoadError, StaleNotice } from "@/components/feedback/DataNotice";
import { LiveMatchList } from "./LiveMatchList";
import { MatchweekNav } from "./MatchweekNav";
import { LEAGUES } from "@/lib/domain/leagues";
import { currentMatchday, matchdaysWithFixtures } from "@/lib/domain/matchweek";
import type { LeagueCode, Match } from "@/lib/domain/types";
import { getMatchweekFixtures, getSeason, type SeasonPayload } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export interface ScheduleViewProps {
  league: LeagueCode;
  /** `null` shows the league's current matchweek. */
  matchday: number | null;
}

function matchesOf(season: SeasonPayload, matchday: number): Match[] {
  return season.matches.filter((match) => match.matchday === matchday);
}

/**
 * The schedule of one matchweek. Resolves the default matchweek, prefers the
 * fresh matchday listing and degrades to the season listing when that fails,
 * so a provider outage shows older fixtures with a notice instead of an error.
 */
export async function ScheduleView({ league, matchday }: ScheduleViewProps) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  const now = nowMs();
  const [season, listing] = await Promise.all([
    load(getSeason(league)),
    matchday === null ? Promise.resolve(null) : load(getMatchweekFixtures(league, matchday)),
  ]);

  const current = season.ok ? currentMatchday(season.data.matches, now, season.data.league.currentMatchday) : null;

  if (matchday === null) {
    if (!season.ok) {
      return <LoadError reason={season.reason} />;
    }
    const selected = current ?? 1;
    return (
      <ScheduleContent
        league={league}
        matchday={selected}
        current={current}
        matches={matchesOf(season.data, selected)}
        fetchedAt={season.fetchedAt}
        stale={season.stale}
        available={matchdaysWithFixtures(season.data.matches)}
        emblemUrl={season.data.league.emblemUrl}
        renderedAt={now}
      />
    );
  }

  if (listing?.ok) {
    return (
      <ScheduleContent
        league={league}
        matchday={matchday}
        current={current}
        matches={listing.data}
        fetchedAt={listing.fetchedAt}
        stale={listing.stale}
        available={season.ok ? matchdaysWithFixtures(season.data.matches) : [matchday]}
        emblemUrl={season.ok ? season.data.league.emblemUrl : null}
        renderedAt={now}
      />
    );
  }

  if (season.ok) {
    // The fresh listing failed, but the season listing still holds this matchweek: show those fixtures, flagged stale.
    return (
      <ScheduleContent
        league={league}
        matchday={matchday}
        current={current}
        matches={matchesOf(season.data, matchday)}
        fetchedAt={season.fetchedAt}
        stale
        available={matchdaysWithFixtures(season.data.matches)}
        emblemUrl={season.data.league.emblemUrl}
        renderedAt={now}
      />
    );
  }

  return <LoadError reason={listing && !listing.ok ? listing.reason : season.reason} />;
}

interface ScheduleContentProps {
  league: LeagueCode;
  matchday: number;
  current: number | null;
  matches: Match[];
  /** When the shown fixtures were last fetched from the provider. */
  fetchedAt: string;
  stale: boolean;
  available: number[];
  emblemUrl: string | null;
  /** Request-time clock, handed to the client so both render the same minute estimates. */
  renderedAt: number;
}

function ScheduleContent({ league, matchday, current, matches, fetchedAt, stale, available, emblemUrl, renderedAt }: ScheduleContentProps) {
  const definition = LEAGUES[league];
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <h1 className="text-xl font-bold sm:text-2xl">Lịch trận {definition.nameVi}</h1>
        <MatchweekNav
          league={league}
          section="schedule"
          matchday={matchday}
          total={definition.matchdayCount}
          current={current}
          available={available}
        />
      </header>
      {stale && <StaleNotice fetchedAt={fetchedAt} />}
      <LiveMatchList
        key={`${league}:${matchday}:${fetchedAt}`}
        league={league}
        matchday={matchday}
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
