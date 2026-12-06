/**
 * Wire shapes of football-data.org v4 — only the fields this app reads.
 * Everything optional is optional because the free tier omits some fields
 * (for example `venue` and `minute` never appear on matches).
 */

export interface FdTeam {
  id: number;
  name: string;
  shortName: string | null;
  tla: string | null;
  crest: string | null;
}

export interface FdCompetition {
  id: number;
  name: string;
  code: string;
  emblem: string | null;
}

export interface FdSeason {
  id: number;
  startDate: string | null;
  endDate: string | null;
  currentMatchday: number | null;
}

export interface FdScoreSide {
  home: number | null;
  away: number | null;
}

export interface FdScore {
  winner: string | null;
  duration: string | null;
  fullTime: FdScoreSide | null;
  halfTime: FdScoreSide | null;
}

export interface FdMatch {
  id: number;
  utcDate: string;
  status: string | null;
  matchday: number | null;
  stage: string | null;
  lastUpdated: string | null;
  homeTeam: FdTeam;
  awayTeam: FdTeam;
  score: FdScore | null;
  competition: FdCompetition;
  season: FdSeason;
}

/**
 * A matches listing. Without query parameters the provider returns the whole
 * current season; the season itself is only attached to each match, not to
 * the envelope.
 */
export interface FdMatchesResponse {
  competition?: FdCompetition;
  filters?: { season?: string | null; matchday?: string | null } | null;
  matches: FdMatch[] | null;
}

export interface FdStandingRow {
  position: number;
  team: FdTeam;
  playedGames: number;
  form: string | null;
  won: number;
  draw: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
}

export interface FdStandingsResponse {
  competition: FdCompetition;
  season: FdSeason;
  standings: {
    stage: string;
    type: string;
    group: string | null;
    table: FdStandingRow[] | null;
  }[];
}

export interface FdScorer {
  player: {
    id: number;
    name: string;
    dateOfBirth: string | null;
    nationality: string | null;
    section: string | null;
  };
  team: FdTeam;
  goals: number;
  assists: number | null;
  penalties: number | null;
  playedMatches: number | null;
}

export interface FdScorersResponse {
  competition: FdCompetition;
  season: FdSeason;
  scorers: FdScorer[] | null;
}

export interface FdTeamResponse extends FdTeam {
  venue: string | null;
  founded: number | null;
  clubColors: string | null;
  website: string | null;
  coach: { id: number; name: string } | null;
  squad: {
    id: number;
    name: string;
    position: string | null;
    dateOfBirth: string | null;
    nationality: string | null;
  }[] | null;
}

/** Error body the provider returns with a non-2xx status. */
export interface FdErrorBody {
  message?: string;
  errorCode?: number | string;
}
