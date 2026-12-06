/**
 * How hot is this match?
 *
 * A deterministic score in 0–100 from the league table and recent form. Each
 * factor is normalised to 0–1 and weighted; the weights add up to 1, so the
 * score can never leave that range. Pure functions: the same table and the
 * same fixtures always give the same scores and the same order.
 * `docs/hotness.md` explains each derivation and must name the constants used
 * here (a unit test keeps the two in step).
 */
import { derbyName } from "../clubs/derbies";
import type { FormResult, Match, Standing } from "./types";
import { isOffSchedule } from "./match-status";

export type HotnessFactor = "title" | "form" | "proximity" | "attack" | "derby";

/** Share of the final score carried by each factor. Adds up to 1. */
export const HOTNESS_WEIGHTS: Readonly<Record<HotnessFactor, number>> = {
  title: 0.35,
  form: 0.25,
  proximity: 0.15,
  attack: 0.15,
  derby: 0.1,
};

/** Places that count as being in the title race. */
export const TITLE_RACE_PLACES = 6;

/** A gap of this many places between the clubs brings the proximity factor down to zero. */
export const PROXIMITY_SPAN_PLACES = 10;

/** Goals per game per club at which the attack factor reaches 1. */
export const ATTACK_FULL_GOALS_PER_TEAM = 2.5;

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

/** A factor is cited as a reason once it adds this much to the score (0.08 is 8 of the 100 points). */
export const REASON_MIN_CONTRIBUTION = 0.08;

/** At most this many reasons are cited, the largest contributions first. */
export const REASON_LIMIT = 3;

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

/** How deep a club sits in the title race: 1 for the leader, fading to 0 just outside {@link TITLE_RACE_PLACES}. */
function titleRaceShare(position: number): number {
  return clamp01((TITLE_RACE_PLACES + 1 - position) / TITLE_RACE_PLACES);
}

/** How close two clubs are in the table: 1 for next to each other, 0 at {@link PROXIMITY_SPAN_PLACES} or further. */
function proximityShare(gap: number): number {
  return clamp01((PROXIMITY_SPAN_PLACES - gap) / (PROXIMITY_SPAN_PLACES - 1));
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

function formText(form: readonly FormResult[]): string {
  const LETTER: Record<FormResult, string> = { W: "T", D: "H", L: "B" };
  return form.map((result) => LETTER[result]).join("");
}

/** Decimal comma, as written in Vietnamese, and the same on server and browser. */
function goalsPerGameText(goalsFor: number, played: number): string {
  return played === 0 ? "0" : (goalsFor / played).toFixed(1).replace(".", ",");
}

/** The score of one match against the table it should be judged by. */
export function scoreMatch(match: Fixture, table: readonly Standing[]): HotnessBreakdown {
  const byClub = new Map(table.map((row) => [row.club.id, row]));
  const home = rowFor(byClub, match.home.id);
  const away = rowFor(byClub, match.away.id);

  const formSlots = home.form.length + away.form.length;
  const played = home.played + away.played;
  const derby = derbyName(match.home.id, match.away.id);

  const factors: Record<HotnessFactor, number> = {
    // Both clubs have to be near the top: the better-placed one sets the ceiling, the other pulls it down.
    title: (titleRaceShare(home.position) + titleRaceShare(away.position)) / 2,
    // Points won in the last few matches, as a share of what was available.
    form: formSlots === 0 ? 0 : (formPoints(home.form) + formPoints(away.form)) / (formSlots * FORM_POINTS.W),
    proximity: proximityShare(Math.abs(home.position - away.position)),
    // Average goals scored per club per game, measured against a generous ceiling.
    attack: played === 0 ? 0 : clamp01((home.goalsFor + away.goalsFor) / played / ATTACK_FULL_GOALS_PER_TEAM),
    derby: derby === null ? 0 : 1,
  };

  const total = (Object.keys(HOTNESS_WEIGHTS) as HotnessFactor[]).reduce(
    (sum, factor) => sum + HOTNESS_WEIGHTS[factor] * factors[factor],
    0,
  );
  const score = Math.max(0, Math.min(100, Math.round(100 * total)));

  const rankA = Math.min(home.position, away.position);
  const rankB = Math.max(home.position, away.position);
  // Two title rivals meet, or one of them takes on a club from further down.
  const titleText =
    rankB <= TITLE_RACE_PLACES
      ? `Tranh vô địch (hạng ${rankA} – hạng ${rankB})`
      : `Chạm trán đội tranh vô địch (hạng ${rankA} – hạng ${rankB})`;
  interface Citation {
    factor: HotnessFactor;
    /** Points this factor adds to the score, on the 0–1 scale. */
    contribution: number;
    text: string;
  }
  const measured: Citation[] = [
    {
      factor: "title",
      contribution: HOTNESS_WEIGHTS.title * factors.title,
      text: titleText,
    },
    {
      factor: "form",
      contribution: HOTNESS_WEIGHTS.form * factors.form,
      text: `Phong độ: ${formText(home.form)} – ${formText(away.form)}`,
    },
    {
      factor: "proximity",
      contribution: HOTNESS_WEIGHTS.proximity * factors.proximity,
      text: `Sát nhau trên bảng (cách ${rankB - rankA} bậc)`,
    },
    {
      factor: "attack",
      contribution: HOTNESS_WEIGHTS.attack * factors.attack,
      text: `Hàng công bật lửa (${goalsPerGameText(home.goalsFor, home.played)} – ${goalsPerGameText(away.goalsFor, away.played)} bàn/trận)`,
    },
  ];

  // The largest contributions are cited, and a derby always keeps a place: it is part of what the match is.
  const derbyCitation: Citation = { factor: "derby", contribution: HOTNESS_WEIGHTS.derby, text: derby ?? "" };
  const isDerby = factors.derby > 0;
  const cited = measured
    .filter((citation) => citation.contribution >= REASON_MIN_CONTRIBUTION)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, isDerby ? REASON_LIMIT - 1 : REASON_LIMIT);
  const reasons = (isDerby ? [...cited, derbyCitation] : cited)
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
export function rankMatches<T extends Fixture>(matches: readonly T[], table: readonly Standing[]): Array<RankedMatch & { match: T }> {
  return matches
    .filter((match) => !isOffSchedule(match))
    .map((match) => ({ match, rank: 0, hotness: scoreMatch(match, table) }))
    .sort(
      (a, b) =>
        b.hotness.score - a.hotness.score || Date.parse(a.match.utcDate) - Date.parse(b.match.utcDate) || a.match.id - b.match.id,
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
