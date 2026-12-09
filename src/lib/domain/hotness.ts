/**
 * How hot is this match?
 *
 * A deterministic score in 0–100 from eight factors: the competition table's
 * stakes, the clubs' domestic league standings, recent form, table proximity,
 * scoring rates, historical rivalry, cup pedigree, and domestic league
 * stature. Each factor is normalised to 0–1 and weighted; the weights add up
 * to 1, so the score can never leave that range. Pure functions: the same
 * inputs always give the same scores and the same order.
 * `docs/hotness.md` explains each derivation and must name the constants used
 * here (a unit test keeps the two in step).
 */
import { CLUB_HONOURS, clubHonoursScore } from "../clubs/honours";
import {
  DOMESTIC_LEAGUE_NAMES_VI,
  OTHER_DOMESTIC_LEAGUE_STATURE,
  domesticLeagueOf,
  statureOf,
  type DomesticLeagueCode,
} from "../clubs/league-stature";
import { rivalryFor } from "../clubs/rivalries";
import type { FormResult, Match, Standing } from "./types";
import { isOffSchedule } from "./match-status";
import { formTextVi } from "./standings";

export type HotnessFactor =
  | "title"
  | "domestic"
  | "form"
  | "proximity"
  | "attack"
  | "rivalry"
  | "honours"
  | "leagueStature";

/**
 * How a competition's table is read when scoring: which places race for the
 * top prize (a title, or direct qualification in a cup), what that race is
 * called in Vietnamese, how far apart two clubs can be and still count as
 * close — and whether this competition's table is the clubs' domestic league
 * table at all (it is not, in a cup).
 */
export interface HotnessProfile {
  /** Places that count as being in the race; see `TITLE_RACE_PLACES` for the domestic leagues. */
  hotZonePlaces: number;
  /** How the race is named in a verdict reason, e.g. "Tranh vô địch", "Tranh vé trực tiếp". */
  hotZoneLabel: string;
  /** A gap of this many places between the clubs brings the proximity factor down to zero. */
  proximitySpanPlaces: number;
  /** True when this competition's own table is not the clubs' domestic league table (a cup's league phase). */
  distinctDomesticTable: boolean;
  /** The domestic league this competition's table is, when it is one; null for a cup. */
  domesticLeagueCode: DomesticLeagueCode | null;
}

/** Share of the final score carried by each factor. Adds up to 1. */
export const HOTNESS_WEIGHTS: Readonly<Record<HotnessFactor, number>> = {
  title: 0.22,
  domestic: 0.12,
  form: 0.16,
  proximity: 0.08,
  attack: 0.08,
  rivalry: 0.14,
  honours: 0.12,
  leagueStature: 0.08,
};

/** Places that count as being in the title race. */
export const TITLE_RACE_PLACES = 6;

/** A gap of this many places between the clubs brings the proximity factor down to zero. */
export const PROXIMITY_SPAN_PLACES = 10;

/** Goals per game per club at which the attack factor reaches 1. */
export const ATTACK_FULL_GOALS_PER_TEAM = 2.5;

/** A league of at least this stature counts as a top league when the verdict cites it. */
export const LEAGUE_STATURE_NOTABLE = 0.7;

/** The domestic leagues' table reading; every field a {@link HotnessProfile} has. */
export const DOMESTIC_HOTNESS_PROFILE: HotnessProfile = {
  hotZonePlaces: TITLE_RACE_PLACES,
  hotZoneLabel: "Tranh vô địch",
  proximitySpanPlaces: PROXIMITY_SPAN_PLACES,
  distinctDomesticTable: false,
  domesticLeagueCode: "PL",
};

/** One club's place in its domestic league table, however that table was obtained. */
export interface DomesticStanding {
  position: number;
  /** How many clubs the domestic table holds (20 in most leagues, 18 in some). */
  tableSize: number;
  /** The domestic league's provider code, e.g. `PD`. */
  leagueCode: string;
}

/**
 * What a match's clubs contribute beyond their own competition's table: their
 * domestic league standings, keyed by club id. A club missing from the map
 * simply has no known domestic standing, and the score renormalizes without
 * it — no fake position, no invented penalty.
 */
export type HotnessContext = ReadonlyMap<number, DomesticStanding>;

/** Points per match, as in the league table. */
const FORM_POINTS: Readonly<Record<FormResult, number>> = { W: 3, D: 1, L: 0 };

export type HotTier = "must-watch" | "worth-watching" | "casual";

/** Lowest score of each tier that has a lower bound. */
export const HOTNESS_TIERS = {
  mustWatch: 70,
  worthWatching: 45,
} as const;

export const TIER_LABELS_VI: Readonly<Record<HotTier, string>> = {
  "must-watch": "Nhất định phải xem",
  "worth-watching": "Đáng xem",
  casual: "Xem cho vui",
};

/** A factor is cited as a reason once it adds this much to the score (0.065 is 6.5 of the 100 points). */
export const REASON_MIN_CONTRIBUTION = 0.065;

/** At most this many reasons are cited, the largest contributions first. */
export const REASON_LIMIT = 4;

/** What the scoring needs to know about a fixture beyond its two clubs. */
export type Fixture = Pick<Match, "id" | "home" | "away" | "utcDate" | "status">;

export interface HotnessBreakdown {
  /** Whole number from 0 to 100. */
  score: number;
  tier: HotTier;
  /** Each factor normalised to 0–1. */
  factors: Readonly<Record<HotnessFactor, number>>;
  /** The concrete drivers of the score, in Vietnamese, largest contribution first. */
  reasons: string[];
}

export interface RankedMatch {
  match: Fixture;
  /** 1 is the hottest match of the matchweek. */
  rank: number;
  hotness: HotnessBreakdown;
}

/** Keeps a share between 0 and 1. Anything that is not a finite number counts as nothing. */
function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

/** How deep a club sits in the profile's zone race: 1 for the leader, fading to 0 just outside the zone. */
function titleRaceShare(position: number, hotZonePlaces: number): number {
  return clamp01((hotZonePlaces + 1 - position) / hotZonePlaces);
}

/** How deep a club sits in its domestic table, from the leader's 1 to the last place's 0. */
function domesticShare(standing: DomesticStanding): number {
  return clamp01((standing.tableSize - standing.position) / Math.max(standing.tableSize - 1, 1));
}

/** How close two clubs are in the table: 1 for next to each other, 0 at the profile's span or further. */
function proximityShare(gap: number, spanPlaces: number): number {
  return clamp01((spanPlaces - gap) / (spanPlaces - 1));
}

const NO_ROW: Standing = {
  position: Number.POSITIVE_INFINITY,
  club: { id: 0, name: "", shortName: "", tla: "", crestUrl: null },
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  goalDifference: 0,
  points: 0,
  form: [],
  cleanSheets: 0,
};

/** A club missing from the table (nothing played yet) contributes nothing. */
function rowFor(table: ReadonlyMap<number, Standing>, clubId: number): Standing {
  return table.get(clubId) ?? NO_ROW;
}

function formPoints(form: readonly FormResult[]): number {
  return form.reduce((total, result) => total + FORM_POINTS[result], 0);
}

/** Decimal comma, as written in Vietnamese, and the same on server and browser. */
function goalsPerGameText(goalsFor: number, played: number): string {
  return played === 0 ? "0" : (goalsFor / played).toFixed(1).replace(".", ",");
}

/**
 * The stature of the league a club plays in. For a club the registry does not
 * know, its competition's own league stands in when that is a domestic one;
 * in a cup the club simply takes the fallback stature.
 */
function leagueStatureOf(clubId: number, profile: HotnessProfile): number {
  const league = domesticLeagueOf(clubId);
  if (league !== null) {
    return statureOf(league);
  }
  return profile.distinctDomesticTable ? OTHER_DOMESTIC_LEAGUE_STATURE : statureOf(profile.domesticLeagueCode ?? "");
}

/** League name in Vietnamese, with the provider code as the last resort. */
function leagueNameVi(leagueCode: string): string {
  return DOMESTIC_LEAGUE_NAMES_VI[leagueCode as DomesticLeagueCode] ?? leagueCode;
}

/** How a cup match's clubs stand in their domestic leagues, in words. */
function domesticReasonText(home: DomesticStanding | null, away: DomesticStanding | null): string {
  if (home !== null && away !== null && home.leagueCode === away.leagueCode) {
    const first = Math.min(home.position, away.position);
    const second = Math.max(home.position, away.position);
    return `${leagueNameVi(home.leagueCode)}: hạng ${first} – hạng ${second}`;
  }
  const parts: string[] = [];
  for (const standing of [home, away]) {
    if (standing !== null) {
      parts.push(`${leagueNameVi(standing.leagueCode)}: hạng ${standing.position}`);
    }
  }
  return `Vị thế nội địa (${parts.join(" – ")})`;
}

/** The clubs' UCL-count citation, or the plain rich-cabinet one when neither has a European Cup. */
function honoursReasonText(homeId: number, awayId: number): string {
  const homeUcl = CLUB_HONOURS[homeId]?.ucl ?? 0;
  const awayUcl = CLUB_HONOURS[awayId]?.ucl ?? 0;
  return homeUcl + awayUcl > 0 ? `Bề dày danh hiệu (${homeUcl} – ${awayUcl} C1)` : "Giàu thành tích cúp nội địa & châu Âu";
}

/** Both clubs from a top league is what makes the stature worth citing in a cup. */
function isNotableStature(clubId: number, profile: HotnessProfile): boolean {
  return leagueStatureOf(clubId, profile) >= LEAGUE_STATURE_NOTABLE;
}

/** The stature citation names the leagues, without saying the same one twice. */
function statureReasonText(homeId: number, awayId: number): string {
  const names = new Set<string>();
  for (const clubId of [homeId, awayId]) {
    const league = domesticLeagueOf(clubId);
    if (league !== null) {
      names.add(DOMESTIC_LEAGUE_NAMES_VI[league]);
    }
  }
  return `Vị thế giải đấu (${[...names].join(" – ")})`;
}

/** The score of one match against the table it should be judged by. */
export function scoreMatch(
  match: Fixture,
  table: readonly Standing[],
  profile: HotnessProfile = DOMESTIC_HOTNESS_PROFILE,
  context: HotnessContext = new Map(),
): HotnessBreakdown {
  const byClub = new Map(table.map((row) => [row.club.id, row]));
  const home = rowFor(byClub, match.home.id);
  const away = rowFor(byClub, match.away.id);

  const formSlots = home.form.length + away.form.length;
  const played = home.played + away.played;
  const rivalry = rivalryFor(match.home.id, match.away.id);

  // A club's domestic standing: its own row when this competition is a domestic
  // league, otherwise whatever the auxiliary tables had for it in the context.
  const domesticOf = (clubId: number): DomesticStanding | null => {
    if (!profile.distinctDomesticTable) {
      const row = byClub.get(clubId);
      return row && Number.isFinite(row.position)
        ? { position: row.position, tableSize: Math.max(table.length, 1), leagueCode: profile.domesticLeagueCode ?? "" }
        : null;
    }
    return context.get(clubId) ?? null;
  };
  const homeDomestic = domesticOf(match.home.id);
  const awayDomestic = domesticOf(match.away.id);
  const knownDomestic = (homeDomestic !== null ? 1 : 0) + (awayDomestic !== null ? 1 : 0);

  const factors: Record<HotnessFactor, number> = {
    // Both clubs have to be near the top: the better-placed one sets the ceiling, the other pulls it down.
    title: (titleRaceShare(home.position, profile.hotZonePlaces) + titleRaceShare(away.position, profile.hotZonePlaces)) / 2,
    // Deep in the domestic table counts for something even without title stakes; no table, no claim.
    domestic:
      knownDomestic === 0
        ? 0
        : ((homeDomestic !== null ? domesticShare(homeDomestic) : 0) + (awayDomestic !== null ? domesticShare(awayDomestic) : 0)) /
          knownDomestic,
    // Points won in the last few matches, as a share of what was available.
    form: formSlots === 0 ? 0 : (formPoints(home.form) + formPoints(away.form)) / (formSlots * FORM_POINTS.W),
    proximity: proximityShare(Math.abs(home.position - away.position), profile.proximitySpanPlaces),
    // Average goals scored per club per game, measured against a generous ceiling.
    attack: played === 0 ? 0 : clamp01((home.goalsFor + away.goalsFor) / played / ATTACK_FULL_GOALS_PER_TEAM),
    // The curated rivalry's intensity, from named derbies to Champions League feuds.
    rivalry: rivalry === null ? 0 : rivalry.intensity,
    // The two cabinets, averaged, from the curated honours registry.
    honours: (clubHonoursScore(match.home.id) + clubHonoursScore(match.away.id)) / 2,
    // The two domestic leagues' stature, averaged.
    leagueStature: (leagueStatureOf(match.home.id, profile) + leagueStatureOf(match.away.id, profile)) / 2,
  };

  // A club without a known domestic standing gives that factor no weight at
  // all, rather than a fake value; the rest re-normalize cleanly into 0–100.
  const activeWeights: Record<HotnessFactor, number> = { ...HOTNESS_WEIGHTS, domestic: HOTNESS_WEIGHTS.domestic * (knownDomestic / 2) };
  const totalActive = (Object.keys(activeWeights) as HotnessFactor[]).reduce((sum, factor) => sum + activeWeights[factor], 0);
  const total = (Object.keys(activeWeights) as HotnessFactor[]).reduce(
    (sum, factor) => sum + activeWeights[factor] * factors[factor],
    0,
  );
  const score = Math.max(0, Math.min(100, Math.round((100 * total) / totalActive)));

  const rankA = Math.min(home.position, away.position);
  const rankB = Math.max(home.position, away.position);
  // Two clubs from the zone race meet, or one of them takes on a club from further down.
  const titleText =
    rankB <= profile.hotZonePlaces
      ? `${profile.hotZoneLabel} (hạng ${rankA} – hạng ${rankB})`
      : `Chạm trán đội ${profile.hotZoneLabel.toLowerCase()} (hạng ${rankA} – hạng ${rankB})`;
  interface Citation {
    factor: HotnessFactor;
    /** Points this factor adds to the score, on the 0–1 scale, after re-normalization. */
    contribution: number;
    text: string;
  }
  const contributionOf = (factor: HotnessFactor): number => (activeWeights[factor] * factors[factor]) / totalActive;
  const measured: Citation[] = [
    {
      factor: "title",
      contribution: contributionOf("title"),
      text: titleText,
    },
    // Domestic standings say nothing a league table has not already said; cite them only in a cup.
    ...(profile.distinctDomesticTable && homeDomestic !== null && awayDomestic !== null
      ? [{ factor: "domestic" as const, contribution: contributionOf("domestic"), text: domesticReasonText(homeDomestic, awayDomestic) }]
      : []),
    {
      factor: "form",
      contribution: contributionOf("form"),
      text: `Phong độ: ${formTextVi(home.form)} – ${formTextVi(away.form)}`,
    },
    {
      factor: "proximity",
      contribution: contributionOf("proximity"),
      text: `Sát nhau trên bảng (cách ${rankB - rankA} bậc)`,
    },
    {
      factor: "attack",
      contribution: contributionOf("attack"),
      text: `Hàng công bật lửa (${goalsPerGameText(home.goalsFor, home.played)} – ${goalsPerGameText(away.goalsFor, away.played)} bàn/trận)`,
    },
    {
      factor: "honours",
      contribution: contributionOf("honours"),
      text: honoursReasonText(match.home.id, match.away.id),
    },
    // Stature is cited only in a cup, and only when both clubs come from a top league.
    ...(profile.distinctDomesticTable &&
    isNotableStature(match.home.id, profile) &&
    isNotableStature(match.away.id, profile)
      ? [{ factor: "leagueStature" as const, contribution: contributionOf("leagueStature"), text: statureReasonText(match.home.id, match.away.id) }]
      : []),
  ];

  // The largest contributions are cited, and a rivalry always keeps a place: it is part of what the match is.
  const rivalryCitation: Citation = { factor: "rivalry", contribution: contributionOf("rivalry"), text: rivalry === null ? "" : rivalry.nameVi };
  const isRivalry = factors.rivalry > 0;
  const cited = measured
    .filter((citation) => citation.contribution >= REASON_MIN_CONTRIBUTION)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, isRivalry ? REASON_LIMIT - 1 : REASON_LIMIT);
  const reasons = (isRivalry ? [...cited, rivalryCitation] : cited)
    .sort((a, b) => b.contribution - a.contribution)
    .map((citation) => citation.text);

  return { score, tier: hotnessTier(score), factors, reasons };
}

export function hotnessTier(score: number): HotTier {
  if (score >= HOTNESS_TIERS.mustWatch) {
    return "must-watch";
  }
  return score >= HOTNESS_TIERS.worthWatching ? "worth-watching" : "casual";
}

/**
 * Every fixture scored and ordered hottest first. Ties go to the earlier
 * kickoff, then to the lower match id, so the order never depends on how the
 * provider listed the fixtures.
 */
export function rankMatches<T extends Fixture>(
  matches: readonly T[],
  table: readonly Standing[],
  profile: HotnessProfile = DOMESTIC_HOTNESS_PROFILE,
  context: HotnessContext = new Map(),
): Array<RankedMatch & { match: T }> {
  return matches
    .filter((match) => !isOffSchedule(match))
    .map((match) => ({ match, rank: 0, hotness: scoreMatch(match, table, profile, context) }))
    .sort(
      (a, b) =>
        b.hotness.score - a.hotness.score || Date.parse(a.match.utcDate) - Date.parse(b.match.utcDate) || a.match.id - b.match.id,
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
