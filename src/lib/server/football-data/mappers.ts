/**
 * Pure mappings from the provider's wire format to domain types.
 * No I/O and no environment access, so they are unit-tested against recorded
 * responses.
 */
import type {
  Club,
  ClubProfile,
  FormResult,
  League,
  LeagueCode,
  Match,
  MatchScore,
  MatchStatus,
  MatchWinner,
  PlayerRecord,
  PlayerSection,
  Standing,
  SquadPlayer,
} from "@/lib/domain/types";
import { LEAGUE_LIST } from "@/lib/domain/leagues";
import { ProviderError } from "./errors";
import type {
  FdCompetition,
  FdMatch,
  FdMatchesResponse,
  FdScorer,
  FdScorersResponse,
  FdSeason,
  FdScoreSide,
  FdStandingRow,
  FdStandingsResponse,
  FdTeam,
  FdTeamResponse,
} from "./wire";

const MATCH_STATUSES: readonly MatchStatus[] = [
  "SCHEDULED",
  "TIMED",
  "IN_PLAY",
  "PAUSED",
  "FINISHED",
  "POSTPONED",
  "SUSPENDED",
  "CANCELLED",
  "AWARDED",
  "TBD",
  "WINNER",
];

const PLAYER_SECTIONS: readonly PlayerSection[] = ["Goalkeeper", "Defence", "Midfield", "Offence"];

function playerSection(value: string | null | undefined): PlayerSection | null {
  return PLAYER_SECTIONS.find((known) => known === value) ?? null;
}

/** Maps a provider status to the domain union; anything new degrades to `UNKNOWN` instead of crashing. */
export function mapMatchStatus(status: string | null | undefined): MatchStatus {
  return MATCH_STATUSES.find((known) => known === status) ?? "UNKNOWN";
}

export function mapWinner(winner: string | null | undefined): MatchWinner {
  switch (winner) {
    case "HOME_TEAM":
      return "HOME";
    case "AWAY_TEAM":
      return "AWAY";
    case "DRAW":
      return "DRAW";
    default:
      return null;
  }
}

function goals(side: FdScoreSide | null | undefined, key: "home" | "away"): number | null {
  const value = side?.[key];
  return typeof value === "number" ? value : null;
}

export function mapScore(side: FdScoreSide | null | undefined): MatchScore {
  return { home: goals(side, "home"), away: goals(side, "away") };
}

export function mapClub(team: FdTeam): Club {
  const name = team.name?.trim() || `Club #${team.id}`;
  return {
    id: team.id,
    name,
    shortName: team.shortName?.trim() || name,
    tla: team.tla?.trim() ?? "",
    crestUrl: team.crest || null,
  };
}

/** Season start year, e.g. 2026 for 2026/27. Falls back to inferring it from a date inside the season. */
export function seasonStartYear(season: Pick<FdSeason, "startDate">, dateInSeason?: string): number {
  const fromStartDate = Number(season.startDate?.slice(0, 4));
  if (Number.isInteger(fromStartDate) && fromStartDate > 1800) {
    return fromStartDate;
  }
  const date = dateInSeason ? new Date(dateInSeason) : new Date();
  const valid = !Number.isNaN(date.getTime());
  // European seasons start in late summer; January onward still belongs to the previous start year.
  return valid && date.getUTCMonth() + 1 >= 7 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
}

export function mapMatch(raw: FdMatch, league: LeagueCode): Match {
  return {
    id: raw.id,
    league,
    seasonStartYear: seasonStartYear(raw.season, raw.utcDate),
    matchday: typeof raw.matchday === "number" ? raw.matchday : null,
    stage: raw.stage ?? null,
    utcDate: raw.utcDate,
    status: mapMatchStatus(raw.status),
    lastUpdated: raw.lastUpdated ?? null,
    home: mapClub(raw.homeTeam),
    away: mapClub(raw.awayTeam),
    score: mapScore(raw.score?.fullTime),
    halfTimeScore: mapScore(raw.score?.halfTime),
    winner: mapWinner(raw.score?.winner),
  };
}

/** Recent form as the provider would send it (`"W,D,L"`, oldest first); the free tier sends `null`. */
export function parseFormString(form: string | null | undefined): FormResult[] {
  if (!form) {
    return [];
  }
  return form
    .split(",")
    .map((entry) => entry.trim().toUpperCase())
    .filter((entry): entry is FormResult => entry === "W" || entry === "D" || entry === "L");
}

export interface StandingExtras {
  /** Most recent results, oldest first. */
  form: FormResult[];
  cleanSheets: number;
}

export function mapStanding(row: FdStandingRow, extras: StandingExtras): Standing {
  return {
    position: row.position,
    club: mapClub(row.team),
    played: row.playedGames,
    won: row.won,
    drawn: row.draw,
    lost: row.lost,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    goalDifference: row.goalDifference,
    points: row.points,
    form: extras.form,
    cleanSheets: extras.cleanSheets,
  };
}

/** The overall (`TOTAL`) table of a standings response, in the provider's official order. */
export function mapStandingsRows(
  response: FdStandingsResponse,
  extrasFor: (teamId: number) => StandingExtras,
): Standing[] {
  const table = response.standings.find((group) => group.type === "TOTAL")?.table ?? [];
  return table.map((row) => mapStanding(row, extrasFor(row.team.id)));
}

export function mapPlayerRecord(scorer: FdScorer): PlayerRecord {
  return {
    id: scorer.player.id,
    name: scorer.player.name,
    nationality: scorer.player.nationality,
    dateOfBirth: scorer.player.dateOfBirth,
    section: playerSection(scorer.player.section),
    club: mapClub(scorer.team),
    goals: scorer.goals,
    // The provider sends null rather than 0 for assists, penalties and appearances it did not record.
    assists: scorer.assists ?? 0,
    penalties: scorer.penalties ?? 0,
    appearances: scorer.playedMatches ?? 0,
  };
}

/** Scorers best first: goals, then assists, then name for a stable order. */
export function mapScorers(response: FdScorersResponse): PlayerRecord[] {
  return (response.scorers ?? [])
    .map(mapPlayerRecord)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name, "en"));
}

export function mapLeague(competition: FdCompetition | undefined, season: FdSeason): League | null {
  // Matched by provider code, so a future competition whose app code differs from the provider's still maps.
  const definition = competition ? LEAGUE_LIST.find((league) => league.providerCode === competition.code) : undefined;
  if (!competition || !definition) {
    return null;
  }
  return {
    code: definition.code,
    slug: definition.slug,
    name: definition.name,
    nameVi: definition.nameVi,
    emblemUrl: competition.emblem || definition.emblemPath,
    seasonStartYear: seasonStartYear(season),
    currentMatchday: season.currentMatchday ?? null,
  };
}

export interface SeasonPayload {
  league: League;
  matches: Match[];
}

/** A whole-season matches listing. Without parameters the provider attaches the season to each match, not the envelope. */
export function mapSeason(response: FdMatchesResponse, league: LeagueCode): SeasonPayload {
  const season: FdSeason =
    response.matches?.[0]?.season ??
    ({ id: 0, startDate: response.filters?.season ?? null, endDate: null, currentMatchday: null } satisfies FdSeason);
  const mapped = mapLeague(response.competition, season);
  if (!mapped) {
    throw new ProviderError("invalid_response", {
      message: `Provider returned competition ${response.competition?.code ?? "none"} where ${league} was requested`,
    });
  }
  return { league: mapped, matches: (response.matches ?? []).map((match) => mapMatch(match, league)) };
}

export function parseClubColors(colors: string | null | undefined): string[] {
  return (colors ?? "")
    .split("/")
    .map((color) => color.trim())
    .filter((color) => color.length > 0);
}

export function mapClubProfile(raw: FdTeamResponse): ClubProfile {
  const squad: SquadPlayer[] = (raw.squad ?? []).map((player) => ({
    id: player.id,
    name: player.name,
    position: playerSection(player.position),
    nationality: player.nationality,
    dateOfBirth: player.dateOfBirth,
  }));
  return {
    ...mapClub(raw),
    venue: raw.venue?.trim() || null,
    founded: typeof raw.founded === "number" ? raw.founded : null,
    clubColors: parseClubColors(raw.clubColors),
    website: raw.website?.trim() || null,
    coach: raw.coach ? { id: raw.coach.id, name: raw.coach.name } : null,
    squad,
  };
}
