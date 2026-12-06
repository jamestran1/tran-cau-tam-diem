/**
 * Typed, cached access to football-data.org v4.
 *
 * Server-only: every function reads the API key from the server environment
 * through `env.ts`, goes through the shared TTL cache (single-flight, stale on
 * error) and returns frozen domain objects.
 */
import "server-only";

import type { ClubProfile, LeagueCode, PlayerRecord, Standing } from "@/lib/domain/types";
import { cleanSheetCount, recentForm } from "@/lib/domain/standings";
import { getSharedCache, type Cached } from "../cache";
import { footballData } from "./client";
import { mapClubProfile, mapScorers, mapSeason, mapStandingsRows, type SeasonPayload } from "./mappers";
import { fixturesTtlMs, SCORERS_LIMIT, TTL_MS } from "./policy";
import type { FdMatchesResponse, FdScorersResponse, FdStandingsResponse, FdTeamResponse } from "./wire";

/** The league's whole current season: every fixture with status and score. */
export function getSeason(league: LeagueCode): Promise<Cached<SeasonPayload>> {
  return getSharedCache().get(`season:${league}`, TTL_MS.fixtures, async () =>
    mapSeason(await footballData.get<FdMatchesResponse>(`/competitions/${league}/matches`), league),
  );
}

export async function getSeasonMatches(league: LeagueCode): Promise<Cached<SeasonPayload["matches"]>> {
  const season = await getSeason(league);
  return { data: season.data.matches, fetchedAt: season.fetchedAt, stale: season.stale };
}

/** League facts (emblem, current matchday, season start year), as reported with the season fixtures. */
export async function getLeague(league: LeagueCode): Promise<Cached<SeasonPayload["league"]>> {
  const season = await getSeason(league);
  return { data: season.data.league, fetchedAt: season.fetchedAt, stale: season.stale };
}

/** Fixtures of one matchday, kept fresh while any of them is in play. */
export function getMatchdayMatches(league: LeagueCode, matchday: number): Promise<Cached<SeasonPayload["matches"]>> {
  return getSharedCache().get(`matchday:${league}:${matchday}`, fixturesTtlMs, async () =>
    mapSeason(await footballData.get<FdMatchesResponse>(`/competitions/${league}/matches?matchday=${matchday}`), league).matches,
  );
}

/**
 * The provider's official table, enriched with recent form and clean sheets
 * computed from the season's results (fields the free tier does not send).
 */
export async function getStandings(league: LeagueCode): Promise<Cached<Standing[]>> {
  const [official, season] = await Promise.all([
    getSharedCache().get(`standings:${league}`, TTL_MS.standings, () =>
      footballData.get<FdStandingsResponse>(`/competitions/${league}/standings`),
    ),
    getSeasonMatches(league),
  ]);

  const standings = mapStandingsRows(official.data, (teamId) => ({
    form: recentForm(season.data, teamId),
    cleanSheets: cleanSheetCount(season.data, teamId),
  }));
  return {
    data: standings,
    fetchedAt: official.fetchedAt,
    stale: official.stale || season.stale,
  };
}

/** Every player the provider lists as having scored this season, best first. */
export function getScorers(league: LeagueCode): Promise<Cached<PlayerRecord[]>> {
  return getSharedCache().get(`scorers:${league}`, TTL_MS.scorers, async () =>
    mapScorers(await footballData.get<FdScorersResponse>(`/competitions/${league}/scorers?limit=${SCORERS_LIMIT}`)),
  );
}

/** Club details: home venue, colours, squad. */
export function getClubProfile(clubId: number): Promise<Cached<ClubProfile>> {
  return getSharedCache().get(`club:${clubId}`, TTL_MS.clubProfile, async () =>
    mapClubProfile(await footballData.get<FdTeamResponse>(`/teams/${clubId}`)),
  );
}
