/**
 * Typed, cached access to football-data.org v4.
 *
 * Server-only: every function reads the API key from the server environment
 * through `env.ts`, goes through the shared TTL cache (single-flight, stale on
 * error) and returns frozen domain objects.
 */
import "server-only";

import type { ClubProfile, LeagueCode, Match, PlayerRecord, Standing } from "@/lib/domain/types";
import { LEAGUES, LEAGUE_LIST } from "@/lib/domain/leagues";
import { contradictsClock, isBehindSnapshot, reconcileMatches, reconcileWithPrevious } from "@/lib/domain/fixtures";
import { cleanSheetCount, computeTable, recentForm } from "@/lib/domain/standings";
import { getSharedCache, type Cached, type TtlCache, type TtlResolver } from "../cache";
import { nowMs } from "../clock";
import { footballData, type FootballDataClient } from "./client";
import { ProviderError } from "./errors";
import { mapClubProfile, mapScorers, mapSeason, mapStandingsRows, type SeasonPayload } from "./mappers";
import { fixturesTtlMs, SCORERS_LIMIT, TTL_MS } from "./policy";
import type { FdMatchesResponse, FdScorersResponse, FdStandingsResponse, FdTeamResponse } from "./wire";

export type { SeasonPayload };

/** Every provider URL addresses a competition by its registry `providerCode`. */
function competitionPath(league: LeagueCode, suffix: string): string {
  return `/competitions/${LEAGUES[league].providerCode}${suffix}`;
}

/** The season listing follows the same lifetime as any fixture list: short while a match is in play, cut at the next kickoff. */
const seasonTtl: TtlResolver<SeasonPayload> = (season, fetchedAtMs) => fixturesTtlMs(season.matches, fetchedAtMs);

/**
 * The provider answers from several cache nodes, and one of them now and then
 * serves a copy of the schedule that is a day old. Such an answer is worth a
 * second attempt straight away: it is either behind what is already held or it
 * contradicts the clock.
 */
function isStaleFixtures(loaded: Match[], previous: Match[] | undefined): boolean {
  return contradictsClock(loaded, nowMs()) || isBehindSnapshot(loaded, previous);
}

function isStaleSeason(loaded: SeasonPayload, previous: SeasonPayload | undefined): boolean {
  return isStaleFixtures(loaded.matches, previous?.matches);
}

/** The league's whole current season: every fixture with status and score. */
export function getSeason(league: LeagueCode): Promise<Cached<SeasonPayload>> {
  return getSharedCache().get(
    `season:${league}`,
    seasonTtl,
    async () => mapSeason(await footballData.get<FdMatchesResponse>(competitionPath(league, "/matches")), league),
    {
      reconcile: (previous, next) => ({ ...next, matches: reconcileMatches(next.matches, previous?.matches ?? []) }),
      retryIf: isStaleSeason,
    },
  );
}

export async function getSeasonMatches(league: LeagueCode): Promise<Cached<Match[]>> {
  const season = await getSeason(league);
  return { data: season.data.matches, fetchedAt: season.fetchedAt, stale: season.stale };
}

/** League facts (emblem, current matchday, season start year), as reported with the season fixtures. */
export async function getLeague(league: LeagueCode): Promise<Cached<SeasonPayload["league"]>> {
  const season = await getSeason(league);
  return { data: season.data.league, fetchedAt: season.fetchedAt, stale: season.stale };
}

/** Fixtures of one matchday straight from the matchday listing, kept fresh while any of them is in play. */
export function getMatchdayMatches(league: LeagueCode, matchday: number): Promise<Cached<Match[]>> {
  return getSharedCache().get(
    `matchday:${league}:${matchday}`,
    fixturesTtlMs,
    async () =>
      mapSeason(await footballData.get<FdMatchesResponse>(competitionPath(league, `/matches?matchday=${matchday}`)), league)
        .matches,
    { reconcile: reconcileWithPrevious, retryIf: isStaleFixtures },
  );
}

/**
 * Fixtures of one matchweek for display: the matchday listing, reconciled
 * against the season listing so a stale pre-match snapshot from the provider
 * cannot show a played match as not started.
 */
export async function getMatchweekFixtures(league: LeagueCode, matchday: number): Promise<Cached<Match[]>> {
  const [listing, season] = await Promise.all([getMatchdayMatches(league, matchday), getSeasonMatches(league)]);
  const fromSeason = season.data.filter((match) => match.matchday === matchday);
  return {
    data: reconcileMatches(listing.data, fromSeason),
    fetchedAt: listing.fetchedAt > season.fetchedAt ? listing.fetchedAt : season.fetchedAt,
    stale: listing.stale || season.stale,
  };
}

/**
 * The fixtures of one knockout stage, cut from the season listing: the provider
 * has no per-stage listing of its own. The season listing's lifetime already
 * shortens while any of its matches is in play, so these stay fresh too.
 */
export async function getKnockoutFixtures(league: LeagueCode, stage: string): Promise<Cached<Match[]>> {
  const season = await getSeasonMatches(league);
  return {
    data: season.data.filter((match) => match.stage === stage),
    fetchedAt: season.fetchedAt,
    stale: season.stale,
  };
}

/**
 * The provider's official table, enriched with recent form and clean sheets
 * computed from the season's results (fields the free tier does not send).
 */
export async function getStandings(league: LeagueCode): Promise<Cached<Standing[]>> {
  const [official, season] = await Promise.all([
    getSharedCache().get(`standings:${league}`, TTL_MS.standings, () =>
      footballData.get<FdStandingsResponse>(competitionPath(league, "/standings")),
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

/** A table to judge a matchweek by, and where it came from. */
export interface TableAsOf {
  standings: Standing[];
  /** `official`: the provider's current table. `computed`: built from the season's results. */
  basis: "official" | "computed";
  /** The matchweek a computed table stops before, i.e. the table as it stood entering that round. */
  beforeMatchday: number | null;
}

/**
 * The table a matchweek should be judged against: the live one for the
 * current or a coming matchweek, and for a past matchweek the table as it
 * stood when that round began, computed from results. When the official
 * table cannot be had, the season's results stand in, flagged as not official.
 */
export async function getTableAsOf(league: LeagueCode, matchday: number): Promise<Cached<TableAsOf>> {
  const season = await getSeason(league);
  const reported = season.data.league.currentMatchday;
  const isPast = reported !== null && matchday < reported;

  if (isPast) {
    return {
      data: { standings: computeTable(season.data.matches, { beforeMatchday: matchday }), basis: "computed", beforeMatchday: matchday },
      fetchedAt: season.fetchedAt,
      stale: season.stale,
    };
  }

  const computed: TableAsOf = { standings: computeTable(season.data.matches), basis: "computed", beforeMatchday: null };
  try {
    const official = await getStandings(league);
    return { data: { standings: official.data, basis: "official", beforeMatchday: null }, fetchedAt: official.fetchedAt, stale: official.stale };
  } catch (error) {
    if (computed.standings.length === 0) {
      // No results to build a table from either: there is nothing trustworthy to score against.
      throw error;
    }
    return { data: computed, fetchedAt: season.fetchedAt, stale: true };
  }
}

/** Every player the provider lists as having scored this season, best first. */
export function getScorers(league: LeagueCode): Promise<Cached<PlayerRecord[]>> {
  return getSharedCache().get(`scorers:${league}`, TTL_MS.scorers, async () =>
    mapScorers(await footballData.get<FdScorersResponse>(competitionPath(league, `/scorers?limit=${SCORERS_LIMIT}`))),
  );
}

/**
 * Whether the API plan includes this competition, asked once a day. A 403
 * answer means the plan does not pay for it; any other failure (network,
 * timeout, rate limit) must not hide a competition, so it counts as available.
 */
export function isCompetitionAvailable(
  league: LeagueCode,
  client: FootballDataClient = footballData,
  cache: TtlCache = getSharedCache(),
): Promise<Cached<boolean>> {
  return cache.get(`available:${league}`, TTL_MS.availability, async () => {
    try {
      await client.get(competitionPath(league, ""));
      return true;
    } catch (error) {
      return error instanceof ProviderError && error.status === 403 ? false : true;
    }
  });
}

/** The covered competitions the API plan can read, in display order. */
export async function availableLeagueCodes(
  client?: FootballDataClient,
  cache: TtlCache = getSharedCache(),
): Promise<readonly LeagueCode[]> {
  const checks = await Promise.all(
    LEAGUE_LIST.map(async (league) => ({
      code: league.code,
      available: (await isCompetitionAvailable(league.code, client, cache)).data,
    })),
  );
  return checks.filter((check) => check.available).map((check) => check.code);
}

/** Club details: home venue, colours, squad. */
export function getClubProfile(clubId: number): Promise<Cached<ClubProfile>> {
  return getSharedCache().get(`club:${clubId}`, TTL_MS.clubProfile, async () =>
    mapClubProfile(await footballData.get<FdTeamResponse>(`/teams/${clubId}`)),
  );
}
