import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ClubSummary } from "@/components/club/ClubSummary";
import { LoadError } from "@/components/feedback/DataNotice";
import { CompetitionNotAvailable } from "@/components/feedback/CompetitionNotAvailable";
import { isFinished, isOffSchedule } from "@/lib/domain/match-status";
import { computeTable, resultsFor } from "@/lib/domain/standings";
import type { Club, LeagueCode, Match, Standing } from "@/lib/domain/types";
import { getClubProfile, getSeason, getStandings, isCompetitionAvailable } from "@/lib/server/football-data";
import { load } from "@/lib/server/load";
import { nowMs } from "@/lib/server/clock";

export interface ClubViewProps {
  league: LeagueCode;
  clubId: number;
}

const SHOWN = 5;

/** A club that has not settled a match yet: counted, but with nothing to show. */
function unplayedRow(club: Club, position: number): Standing {
  return { position, club, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0, form: [], cleanSheets: 0 };
}

const byKickoff = (a: Match, b: Match) => Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id;

/**
 * A club's season in this league. The club has to belong to the league: it is
 * either named in the table or has fixtures here. When the official table is
 * out of reach, the season's results stand in for it, flagged as not official.
 */
export async function ClubView({ league, clubId }: ClubViewProps) {
  // Nothing below may run at build time: the provider must only be asked once a visitor is waiting.
  await connection();
  if (!(await isCompetitionAvailable(league)).data) {
    return <CompetitionNotAvailable league={league} />;
  }
  const now = nowMs();
  const [table, season, profile] = await Promise.all([
    load(getStandings(league)),
    load(getSeason(league)),
    load(getClubProfile(clubId)),
  ]);

  const matches = season.ok ? season.data.matches.filter((match) => match.home.id === clubId || match.away.id === clubId) : [];
  const official = table.ok ? table.data.find((row) => row.club.id === clubId) : undefined;
  if (!official && matches.length === 0) {
    if (!table.ok && !season.ok) {
      // Nothing could be fetched at all: an outage, not a missing club.
      return <LoadError reason={table.ok ? season.reason : table.reason} />;
    }
    notFound();
  }

  const computed = computeTable(season.ok ? season.data.matches : []);
  const knownClub = matches[0]?.home.id === clubId ? matches[0].home : matches[0]?.away;
  const row =
    official ??
    computed.find((entry) => entry.club.id === clubId) ??
    (knownClub ? unplayedRow(knownClub, computed.length + 1) : undefined);
  if (!row) {
    notFound();
  }
  const fetched = [table.ok ? table.fetchedAt : null, season.ok ? season.fetchedAt : null, profile.ok ? profile.fetchedAt : null]
    .filter((time): time is string => time !== null)
    .sort();
  const stale = (table.ok ? table.stale : true) || (season.ok ? season.stale : true) || (profile.ok ? profile.stale : false);

  return (
    <>
      {!official && (
        <p className="text-xs text-muted">
          Bảng xếp hạng chính thức chưa tải được; vị trí và số liệu dưới đây tính từ kết quả các trận đã đá.
        </p>
      )}
      <ClubSummary
        league={league}
        row={row}
        profile={profile.ok ? profile.data : null}
        results={resultsFor(matches, clubId).slice(-SHOWN).reverse()}
        fixtures={matches
          .filter((match) => !isFinished(match) && !isOffSchedule(match))
          .sort(byKickoff)
          .slice(0, SHOWN)}
        fetchedAt={fetched[0]}
        stale={stale}
        now={now}
      />
    </>
  );
}
