/**
 * Curated stature of the European domestic leagues, and of the league each
 * known club belongs to.
 *
 * The provider exposes seven top-flight tables on the free tier; those are
 * rated by their UEFA-era standing, so a meeting of clubs from strong leagues
 * outweighs an otherwise identical meeting of clubs from weaker ones. A
 * domestic table the free tier does not carry (Türkiye, Czechia, Norway, …)
 * still has a stature: the fallback below. Reviewed each close season, pinned
 * by `league-stature.test.ts` and `docs/hotness.md`.
 */

/** The domestic leagues a club's standing can come from: the seven the free tier exposes. */
export const DOMESTIC_LEAGUE_CODES = ["PL", "SA", "PD", "BL1", "FL1", "DED", "PPL"] as const;

export type DomesticLeagueCode = (typeof DOMESTIC_LEAGUE_CODES)[number];

/** Stature in 0–1, keyed by the provider's competition code. Adds up to the scale, not to anything else. */
export const DOMESTIC_LEAGUE_STATURE: Readonly<Record<DomesticLeagueCode, number>> = {
  PL: 1.0, // Ngoại hạng Anh
  PD: 0.9, // La Liga
  SA: 0.85, // Serie A
  BL1: 0.85, // Bundesliga
  FL1: 0.7, // Ligue 1
  DED: 0.55, // Eredivisie
  PPL: 0.55, // Primeira Liga
};

/** Stature of a domestic league the free tier does not expose. */
export const OTHER_DOMESTIC_LEAGUE_STATURE = 0.35;

/** How each covered league is named in Vietnamese reasons and footnotes. */
export const DOMESTIC_LEAGUE_NAMES_VI: Readonly<Record<DomesticLeagueCode, string>> = {
  PL: "Ngoại hạng Anh",
  SA: "Serie A",
  PD: "La Liga",
  BL1: "Bundesliga",
  FL1: "Ligue 1",
  DED: "Eredivisie",
  PPL: "Primeira Liga",
};

/**
 * The league each known European club belongs to, keyed by provider id. For a
 * club from a league outside the seven, there is no entry: its stature falls
 * back to {@link OTHER_DOMESTIC_LEAGUE_STATURE} and its domestic table is
 * simply not loaded.
 */
export const CLUB_DOMESTIC_LEAGUE: Readonly<Record<number, DomesticLeagueCode>> = {
  // Premier League clubs
  57: "PL", 58: "PL", 61: "PL", 62: "PL", 63: "PL", 64: "PL", 65: "PL", 66: "PL", 67: "PL", 71: "PL", 73: "PL",
  322: "PL", 341: "PL", 349: "PL", 351: "PL", 354: "PL", 397: "PL", 402: "PL", 1044: "PL", 1076: "PL",
  // Serie A clubs
  98: "SA", 99: "SA", 100: "SA", 102: "SA", 103: "SA", 104: "SA", 107: "SA", 108: "SA", 109: "SA", 110: "SA",
  112: "SA", 113: "SA", 115: "SA", 454: "SA", 470: "SA", 471: "SA", 586: "SA", 5890: "SA", 5911: "SA", 7397: "SA",
  // La Liga clubs of the Champions League
  78: "PD", 81: "PD", 86: "PD", 90: "PD", 94: "PD",
  // Bundesliga clubs
  4: "BL1", 5: "BL1", 10: "BL1",
  // Ligue 1 clubs
  521: "FL1", 524: "FL1", 546: "FL1",
  // Eredivisie clubs
  6: "DED", 674: "DED", 675: "DED",
  // Primeira Liga clubs
  498: "PPL", 503: "PPL",
};

/** The stature of a domestic league by provider code; an unknown code takes the fallback. */
export function statureOf(leagueCode: string): number {
  return leagueCode in DOMESTIC_LEAGUE_STATURE ? DOMESTIC_LEAGUE_STATURE[leagueCode as DomesticLeagueCode] : OTHER_DOMESTIC_LEAGUE_STATURE;
}

/** The league a club belongs to, or null for a club the registry does not know. */
export function domesticLeagueOf(clubId: number): DomesticLeagueCode | null {
  return CLUB_DOMESTIC_LEAGUE[clubId] ?? null;
}

/** The stature of the league a club belongs to; an unknown club plays under the fallback. */
export function statureOfClub(clubId: number): number {
  const league = domesticLeagueOf(clubId);
  return league === null ? OTHER_DOMESTIC_LEAGUE_STATURE : statureOf(league);
}
