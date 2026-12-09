/**
 * Curated club honours: the trophy cabinet football-data.org does not expose.
 *
 * Counts are the major titles as of the end of the 2024/25 season: the
 * domestic league and premier cup of the club's own country, the European Cup
 * / Champions League, and the other major European and intercontinental
 * trophies (UEFA Cup / Europa League / Conference League, Cup Winners' Cup,
 * UEFA Super Cup, Club World Cup / Intercontinental Cup). Lesser cups (the
 * Intertoto Cup and pre-war invitational trophies) are not counted. Keyed by
 * provider id, like `rivalries.ts`; reviewed each close season and pinned by
 * `honours.test.ts` and `docs/hotness.md`.
 */

export interface ClubHonours {
  /** European Cup / Champions League titles. */
  ucl: number;
  /** Other major European and intercontinental trophies. */
  otherEuro: number;
  /** Titles of the club's own top-flight league. */
  domesticLeague: number;
  /** Titles of the club's premier domestic knockout cup (FA Cup, Coppa Italia, Copa del Rey, …). */
  domesticCup: number;
}

/**
 * Points a cabinet earns, weighting international silverware above domestic
 * leagues above domestic cups, roughly by how rare each is.
 */
export const HONOURS_POINTS: Readonly<Record<keyof ClubHonours, number>> = {
  ucl: 10,
  otherEuro: 3,
  domesticLeague: 2,
  domesticCup: 1,
};

/** Raw points at which the score reaches its ceiling of 1 — Real Madrid's cabinet, the largest there is. */
export const HONOURS_FULL_POINTS = 290;

export const CLUB_HONOURS: Readonly<Record<number, ClubHonours>> = {
  // Premier League
  57: { ucl: 0, otherEuro: 2, domesticLeague: 13, domesticCup: 14 }, // Arsenal FC (Fairs Cup 1970, Cup Winners' Cup 1994)
  58: { ucl: 1, otherEuro: 1, domesticLeague: 7, domesticCup: 7 }, // Aston Villa FC (European Cup 1982, Super Cup 1982)
  61: { ucl: 2, otherEuro: 8, domesticLeague: 6, domesticCup: 8 }, // Chelsea FC (2× CWC, 2× Europa League, Conference League 2025, 2× Super Cup, Club World Cup 2022)
  62: { ucl: 0, otherEuro: 1, domesticLeague: 9, domesticCup: 5 }, // Everton FC (Cup Winners' Cup 1985)
  63: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Fulham FC
  64: { ucl: 6, otherEuro: 8, domesticLeague: 20, domesticCup: 8 }, // Liverpool FC (3× UEFA Cup, 4× Super Cup, Club World Cup 2019)
  65: { ucl: 1, otherEuro: 3, domesticLeague: 10, domesticCup: 7 }, // Manchester City FC (Cup Winners' Cup 1970, Super Cup 2023, Club World Cup 2023)
  66: { ucl: 3, otherEuro: 5, domesticLeague: 20, domesticCup: 13 }, // Manchester United FC (CWC 1991, Europa League 2017, Super Cup 1991, 2× world title)
  67: { ucl: 0, otherEuro: 1, domesticLeague: 4, domesticCup: 6 }, // Newcastle United FC (Fairs Cup 1969)
  71: { ucl: 0, otherEuro: 0, domesticLeague: 6, domesticCup: 2 }, // Sunderland AFC
  73: { ucl: 0, otherEuro: 4, domesticLeague: 2, domesticCup: 8 }, // Tottenham Hotspur FC (CWC 1963, 2× UEFA Cup, Europa League 2025)
  322: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Hull City AFC
  341: { ucl: 0, otherEuro: 1, domesticLeague: 3, domesticCup: 1 }, // Leeds United AFC (Fairs Cup 1968)
  349: { ucl: 0, otherEuro: 1, domesticLeague: 1, domesticCup: 1 }, // Ipswich Town FC (UEFA Cup 1981)
  351: { ucl: 2, otherEuro: 1, domesticLeague: 1, domesticCup: 2 }, // Nottingham Forest FC (European Cup 1979, 1980; Super Cup 1979)
  354: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 1 }, // Crystal Palace FC (FA Cup 2025)
  397: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Brighton & Hove Albion FC
  402: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Brentford FC
  1044: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // AFC Bournemouth
  1076: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 1 }, // Coventry City FC (FA Cup 1987)
  // Serie A
  98: { ucl: 7, otherEuro: 11, domesticLeague: 19, domesticCup: 5 }, // Milan (2× CWC, 5× Super Cup, 3× Intercontinental, Club World Cup 2007)
  99: { ucl: 0, otherEuro: 1, domesticLeague: 2, domesticCup: 6 }, // Fiorentina (Cup Winners' Cup 1961)
  100: { ucl: 0, otherEuro: 2, domesticLeague: 3, domesticCup: 9 }, // AS Roma (Fairs Cup 1961, Conference League 2022)
  102: { ucl: 0, otherEuro: 1, domesticLeague: 1, domesticCup: 1 }, // Atalanta BC (Europa League 2024)
  103: { ucl: 0, otherEuro: 0, domesticLeague: 7, domesticCup: 2 }, // Bologna FC 1909
  104: { ucl: 0, otherEuro: 0, domesticLeague: 1, domesticCup: 0 }, // Cagliari Calcio
  107: { ucl: 0, otherEuro: 0, domesticLeague: 9, domesticCup: 1 }, // Genoa CFC
  108: { ucl: 3, otherEuro: 3, domesticLeague: 20, domesticCup: 9 }, // Inter (3× UEFA Cup)
  109: { ucl: 2, otherEuro: 9, domesticLeague: 36, domesticCup: 15 }, // Juventus (3× UEFA Cup, CWC 1984, 2× Super Cup, 2× Intercontinental, Intertoto 1999)
  110: { ucl: 0, otherEuro: 2, domesticLeague: 2, domesticCup: 7 }, // Lazio (CWC 1999, Super Cup 1999)
  112: { ucl: 0, otherEuro: 5, domesticLeague: 0, domesticCup: 3 }, // Parma Calcio (2× CWC, 2× UEFA Cup, Super Cup 1993)
  113: { ucl: 0, otherEuro: 1, domesticLeague: 4, domesticCup: 6 }, // SSC Napoli (UEFA Cup 1989)
  115: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Udinese Calcio
  454: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Venezia FC
  470: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Frosinone Calcio
  471: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // US Sassuolo Calcio
  586: { ucl: 0, otherEuro: 0, domesticLeague: 7, domesticCup: 5 }, // Torino FC
  5890: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // US Lecce
  5911: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // AC Monza
  7397: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Como 1907
  // Europe: Ajax's pedigree, then every club of the 2026/27 Champions League phase.
  6: { ucl: 1, otherEuro: 2, domesticLeague: 36, domesticCup: 20 }, // AFC Ajax (Super Cup 1972, 1973; + 3 Intercontinental titles not counted)
  4: { ucl: 1, otherEuro: 2, domesticLeague: 8, domesticCup: 5 }, // Borussia Dortmund (CWC 1966, Intercontinental Cup 1997)
  5: { ucl: 6, otherEuro: 5, domesticLeague: 34, domesticCup: 20 }, // FC Bayern München (UEFA Cup 1996, 2× Super Cup, 2× Intercontinental)
  10: { ucl: 0, otherEuro: 0, domesticLeague: 5, domesticCup: 4 }, // VfB Stuttgart
  78: { ucl: 0, otherEuro: 8, domesticLeague: 11, domesticCup: 10 }, // Club Atlético de Madrid (CWC 1962, 3× Europa League, 3× Super Cup, Intercontinental 1974)
  81: { ucl: 5, otherEuro: 15, domesticLeague: 28, domesticCup: 32 }, // FC Barcelona (3× Fairs Cup, 4× CWC, 5× Super Cup, 3× Club World Cup)
  86: { ucl: 15, otherEuro: 16, domesticLeague: 36, domesticCup: 20 }, // Real Madrid CF (2× UEFA Cup, 6× Super Cup, 3× Intercontinental, 5× Club World Cup)
  90: { ucl: 0, otherEuro: 0, domesticLeague: 1, domesticCup: 3 }, // Real Betis Balompié
  94: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 0 }, // Villarreal CF
  498: { ucl: 0, otherEuro: 1, domesticLeague: 21, domesticCup: 18 }, // Sporting Clube de Portugal (CWC 1964)
  503: { ucl: 1, otherEuro: 4, domesticLeague: 30, domesticCup: 19 }, // FC Porto (UEFA Cup 2003, Super Cup 1987, 2× Intercontinental)
  521: { ucl: 0, otherEuro: 0, domesticLeague: 4, domesticCup: 6 }, // Lille OSC
  524: { ucl: 1, otherEuro: 2, domesticLeague: 13, domesticCup: 16 }, // Paris Saint-Germain FC (CWC 1996, Super Cup 2025)
  546: { ucl: 0, otherEuro: 0, domesticLeague: 1, domesticCup: 0 }, // Racing Club de Lens
  610: { ucl: 0, otherEuro: 2, domesticLeague: 25, domesticCup: 19 }, // Galatasaray SK (UEFA Cup and Super Cup, both 2000)
  613: { ucl: 0, otherEuro: 0, domesticLeague: 19, domesticCup: 6 }, // Fenerbahçe SK
  674: { ucl: 1, otherEuro: 2, domesticLeague: 26, domesticCup: 11 }, // PSV (European Cup 1988, UEFA Cup 1978, Intercontinental 1988)
  675: { ucl: 1, otherEuro: 3, domesticLeague: 16, domesticCup: 13 }, // Feyenoord Rotterdam (UEFA Cup 1974, 2002, Intercontinental 1970)
  721: { ucl: 0, otherEuro: 0, domesticLeague: 0, domesticCup: 2 }, // RB Leipzig
  851: { ucl: 0, otherEuro: 0, domesticLeague: 19, domesticCup: 11 }, // Club Brugge KV
  930: { ucl: 0, otherEuro: 0, domesticLeague: 21, domesticCup: 9 }, // SK Slavia Praha
  1887: { ucl: 0, otherEuro: 1, domesticLeague: 13, domesticCup: 13 }, // FK Shakhtar Donetsk (UEFA Cup 2009)
  1899: { ucl: 0, otherEuro: 0, domesticLeague: 13, domesticCup: 16 }, // PAE AEK
  2016: { ucl: 0, otherEuro: 0, domesticLeague: 1, domesticCup: 1 }, // LASK Linz
  5720: { ucl: 0, otherEuro: 0, domesticLeague: 8, domesticCup: 6 }, // Viking FK
  5721: { ucl: 0, otherEuro: 0, domesticLeague: 4, domesticCup: 2 }, // FK Bodø/Glimt
  7509: { ucl: 0, otherEuro: 1, domesticLeague: 13, domesticCup: 9 }, // ŠK Slovan Bratislava (Cup Winners' Cup 1969)
  10233: { ucl: 0, otherEuro: 0, domesticLeague: 1, domesticCup: 1 }, // Sabah FK
};

/** The cabinet's raw points: weighted sum, so the log curve works on one number. */
export function clubHonoursPoints(clubId: number): number {
  const honours = CLUB_HONOURS[clubId];
  if (!honours) {
    return 0;
  }
  return honours.ucl * HONOURS_POINTS.ucl + honours.otherEuro * HONOURS_POINTS.otherEuro + honours.domesticLeague * HONOURS_POINTS.domesticLeague + honours.domesticCup * HONOURS_POINTS.domesticCup;
}

/**
 * The club's pedigree as a share of a full cabinet, in 0–1. Logarithmic: the
 * first handful of trophies moves a club a long way, the fifteenth Champions
 * League moves it only a little further, so decorated giants cluster high
 * instead of flattening everyone else.
 */
export function clubHonoursScore(clubId: number): number {
  const points = clubHonoursPoints(clubId);
  if (points <= 0) {
    return 0;
  }
  return Math.min(1, Math.log1p(points) / Math.log1p(HONOURS_FULL_POINTS));
}
