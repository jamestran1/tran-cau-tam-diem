import type { LeagueCode } from "./types";

/** Static facts about a league that never need a provider request. */
export interface LeagueDefinition {
  code: LeagueCode;
  slug: string;
  name: string;
  nameVi: string;
  /** Path of the emblem on the provider's asset host, used until the API supplies one. */
  emblemPath: string;
  /** Matchdays in a regular season; drives the matchweek picker. */
  matchdayCount: number;
}

const CREST_HOST = "https://crests.football-data.org";

export const LEAGUES: Record<LeagueCode, LeagueDefinition> = {
  PL: {
    code: "PL",
    slug: "premier-league",
    name: "Premier League",
    nameVi: "Ngoại hạng Anh",
    emblemPath: `${CREST_HOST}/PL.png`,
    matchdayCount: 38,
  },
  SA: {
    code: "SA",
    slug: "serie-a",
    name: "Serie A",
    nameVi: "Serie A",
    emblemPath: `${CREST_HOST}/c111.png`,
    matchdayCount: 38,
  },
};

/** Leagues in display order. */
export const LEAGUE_LIST: readonly LeagueDefinition[] = [LEAGUES.PL, LEAGUES.SA];

export function isLeagueCode(value: unknown): value is LeagueCode {
  return typeof value === "string" && value in LEAGUES;
}

export function leagueBySlug(slug: string | undefined): LeagueDefinition | undefined {
  return LEAGUE_LIST.find((league) => league.slug === slug);
}

export function leagueByCode(code: string | undefined): LeagueDefinition | undefined {
  return isLeagueCode(code) ? LEAGUES[code] : undefined;
}
