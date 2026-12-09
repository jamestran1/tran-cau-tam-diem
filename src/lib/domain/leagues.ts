import type { DomesticLeagueCode } from "@/lib/clubs/league-stature";
import type { LeagueCode } from "./types";
import { PROXIMITY_SPAN_PLACES, TITLE_RACE_PLACES, type HotnessProfile } from "./hotness";

/** Static facts about a competition that never need a provider request. */
export interface LeagueDefinition {
  code: LeagueCode;
  /** The provider's competition code in `/competitions/{providerCode}` URLs. */
  providerCode: string;
  slug: string;
  name: string;
  nameVi: string;
  /** Path of the emblem on the provider's asset host, used until the API supplies one. */
  emblemPath: string;
  /** `league`: round-robin matchweeks over one table. `cup`: a league phase followed by knockout rounds. */
  format: "league" | "cup";
  /** Rounds in the league phase; drives the matchweek picker. */
  matchdayCount: number;
  /** Rounds after the league phase, in playing order; each appears once the provider publishes its fixtures. */
  knockoutRounds: readonly KnockoutRound[];
  /** How hotness is scored in this competition. */
  hotnessProfile: HotnessProfile;
  /** Zone boundaries of the league-phase table; null when the table has no zones. */
  standingsZones: StandingZones | null;
}

/** A knockout round of a cup, as the provider names it and the URL addresses it. */
export interface KnockoutRound {
  /** The provider's `stage` value on a match, e.g. `QUARTER_FINALS`. */
  stage: string;
  /** URL segment under the section, e.g. `tu-ket`. */
  slug: string;
  /** Vietnamese name of the round, e.g. `Tứ kết`. */
  label: string;
}

/** Qualification-zone boundaries of a cup's league-phase table, by 1-based position. */
export interface StandingZones {
  /** Positions that qualify directly for the first knockout round. */
  direct: number;
  /** Last position that reaches the play-off; below it a club is eliminated. */
  playoff: number;
}

const CREST_HOST = "https://crests.football-data.org";

/** Both domestic leagues score against a 20-club table with the same stakes; each names its own league for stature. */
const DOMESTIC_PROFILE = (leagueCode: DomesticLeagueCode): HotnessProfile => ({
  hotZonePlaces: TITLE_RACE_PLACES,
  hotZoneLabel: "Tranh vô địch",
  proximitySpanPlaces: PROXIMITY_SPAN_PLACES,
  distinctDomesticTable: false,
  domesticLeagueCode: leagueCode,
});

export const LEAGUES: Record<LeagueCode, LeagueDefinition> = {
  PL: {
    code: "PL",
    providerCode: "PL",
    slug: "premier-league",
    name: "Premier League",
    nameVi: "Ngoại hạng Anh",
    emblemPath: `${CREST_HOST}/PL.png`,
    format: "league",
    matchdayCount: 38,
    knockoutRounds: [],
    hotnessProfile: DOMESTIC_PROFILE("PL"),
    standingsZones: null,
  },
  SA: {
    code: "SA",
    providerCode: "SA",
    slug: "serie-a",
    name: "Serie A",
    nameVi: "Serie A",
    emblemPath: `${CREST_HOST}/c111.png`,
    format: "league",
    matchdayCount: 38,
    knockoutRounds: [],
    hotnessProfile: DOMESTIC_PROFILE("SA"),
    standingsZones: null,
  },
  CL: {
    code: "CL",
    providerCode: "CL",
    slug: "champions-league",
    name: "UEFA Champions League",
    nameVi: "Champions League",
    emblemPath: `${CREST_HOST}/CL.png`,
    format: "cup",
    matchdayCount: 8,
    knockoutRounds: [
      { stage: "PLAYOFF_ROUND", slug: "vong-play-off", label: "Vòng play-off" },
      { stage: "ROUND_OF_16", slug: "vong-1-8", label: "Vòng 1/8" },
      { stage: "QUARTER_FINALS", slug: "tu-ket", label: "Tứ kết" },
      { stage: "SEMI_FINALS", slug: "ban-ket", label: "Bán kết" },
      { stage: "FINAL", slug: "chung-ket", label: "Chung kết" },
    ],
    hotnessProfile: {
      // The top 8 go straight to the round of 16: that is this table's title race.
      hotZonePlaces: 8,
      hotZoneLabel: "Tranh vé trực tiếp",
      proximitySpanPlaces: 18,
      // The cup's own table is not the clubs' domestic league table.
      distinctDomesticTable: true,
      domesticLeagueCode: null,
    },
    standingsZones: { direct: 8, playoff: 24 },
  },
};

/** Leagues in display order. */
export const LEAGUE_LIST: readonly LeagueDefinition[] = [LEAGUES.PL, LEAGUES.SA, LEAGUES.CL];

export function isLeagueCode(value: unknown): value is LeagueCode {
  return typeof value === "string" && value in LEAGUES;
}

export function leagueBySlug(slug: string | undefined): LeagueDefinition | undefined {
  return LEAGUE_LIST.find((league) => league.slug === slug);
}

export function leagueByCode(code: string | undefined): LeagueDefinition | undefined {
  return isLeagueCode(code) ? LEAGUES[code] : undefined;
}

/** A league's knockout round with this slug, if any. */
export function knockoutRoundBySlug(league: LeagueCode, slug: string | undefined): KnockoutRound | undefined {
  return LEAGUES[league].knockoutRounds.find((round) => round.slug === slug);
}

/** A league's knockout round with this provider stage, if any. */
export function knockoutRoundByStage(league: LeagueCode, stage: string | null | undefined): KnockoutRound | undefined {
  return LEAGUES[league].knockoutRounds.find((round) => round.stage === stage);
}
