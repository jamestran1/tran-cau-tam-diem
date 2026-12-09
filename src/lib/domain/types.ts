/**
 * Domain types for the match hub.
 *
 * These describe the app's own vocabulary, not any provider's wire format.
 * Everything in `src/lib/domain` is plain TypeScript: no server-only imports,
 * so both Server and Client Components can use it.
 */

export const LEAGUE_CODES = ["PL", "SA", "CL"] as const;

/** Provider code of a league the app covers. */
export type LeagueCode = (typeof LEAGUE_CODES)[number];

/** A league covered by the app. */
export interface League {
  code: LeagueCode;
  /** URL segment, e.g. `premier-league`. */
  slug: string;
  /** Official name, kept in Latin script (entity names are never translated). */
  name: string;
  /** Vietnamese display name, e.g. `Ngoại hạng Anh`. */
  nameVi: string;
  emblemUrl: string | null;
  /** Start year of the season, e.g. 2026 for 2026/27. */
  seasonStartYear: number;
  /** Matchday the league is in right now, when the provider reports one. */
  currentMatchday: number | null;
}

export interface Club {
  id: number;
  /** Official name, e.g. `Arsenal FC`. */
  name: string;
  shortName: string;
  /** Three-letter abbreviation, e.g. `ARS`. Empty when the provider has none. */
  tla: string;
  crestUrl: string | null;
}

/** Provider match statuses, plus `UNKNOWN` for anything unmapped. */
export type MatchStatus =
  | "SCHEDULED"
  | "TIMED"
  | "IN_PLAY"
  | "PAUSED"
  | "FINISHED"
  | "POSTPONED"
  | "SUSPENDED"
  | "CANCELLED"
  | "AWARDED"
  | "TBD"
  | "WINNER"
  | "UNKNOWN";

export type MatchWinner = "HOME" | "AWAY" | "DRAW" | null;

export interface MatchScore {
  home: number | null;
  away: number | null;
}

export interface Match {
  id: number;
  league: LeagueCode;
  seasonStartYear: number;
  matchday: number | null;
  /** The provider's stage, e.g. `LEAGUE_STAGE` or `QUARTER_FINALS`; null when it sends none. */
  stage: string | null;
  /** Kickoff as an ISO-8601 instant in UTC. */
  utcDate: string;
  status: MatchStatus;
  /** When the provider last changed anything about this match, as an ISO-8601 instant. */
  lastUpdated: string | null;
  home: Club;
  away: Club;
  /** Final score, or the running score while the match is in play. */
  score: MatchScore;
  halfTimeScore: MatchScore;
  winner: MatchWinner;
}

/** Win/draw/loss from the club's point of view. */
export type FormResult = "W" | "D" | "L";

/** One row of a league table. */
export interface Standing {
  position: number;
  club: Club;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Most recent results, oldest first. Empty when none are available. */
  form: FormResult[];
  /** Matches in the same sample where the club conceded no goal. */
  cleanSheets: number;
}

/**
 * Coarse playing section, the only position vocabulary the provider exposes
 * (on the scorers list and on club squads alike).
 */
export type PlayerSection = "Goalkeeper" | "Defence" | "Midfield" | "Offence";

/** The two player leaderboards: goals and assists. */
export type LeaderboardBoard = "goals" | "assists";

export interface SquadPlayer {
  id: number;
  name: string;
  position: PlayerSection | null;
  nationality: string | null;
  /** Date of birth as `YYYY-MM-DD`, when known. */
  dateOfBirth: string | null;
}

/** A player's current-season totals. */
export interface PlayerRecord {
  id: number;
  name: string;
  nationality: string | null;
  /** Date of birth as `YYYY-MM-DD`, when known. */
  dateOfBirth: string | null;
  section: PlayerSection | null;
  club: Club;
  goals: number;
  assists: number;
  penalties: number;
  /** Matches played so far this season. */
  appearances: number;
}

export type NewsCategory = "news" | "prediction" | "preview" | "analysis";

/** The languages the app's feeds publish in, and the one it reads in. */
export type NewsLanguage = "en" | "it" | "vi";

/** Club details beyond the summary that travels with matches and tables. */
export interface ClubProfile extends Club {
  /** Home ground's name. The provider does not attach a venue to matches, so this stands in for it. */
  venue: string | null;
  founded: number | null;
  /** Colours as named by the provider, most prominent first, e.g. `["Sky Blue", "White"]`. */
  clubColors: string[];
  website: string | null;
  coach: { id: number; name: string } | null;
  squad: SquadPlayer[];
}

/** One article from an RSS feed. */
export interface NewsItem {
  id: string;
  /** URL-safe address of the article inside the app's reader, derived from `id`. */
  articleKey: string;
  /** The headline as it will be shown: Vietnamese when the item was translated. */
  title: string;
  /** The headline as the publisher wrote it, kept for the reader view. */
  originalTitle: string;
  /** URL of the original publisher's page. */
  link: string;
  /** Publication time as an ISO-8601 instant, when the feed provides one. */
  publishedAt: string | null;
  source: { id: string; name: string };
  summary: string | null;
  category: NewsCategory;
  /** Ids of the clubs whose aliases appear in the headline or summary. */
  clubIds: number[];
  /** The language the publisher writes in. */
  language: NewsLanguage;
  /** True when `title` and `summary` are Vietnamese translations of a foreign-language source. */
  translated: boolean;
}
