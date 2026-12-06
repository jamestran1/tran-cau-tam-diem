/**
 * Table arithmetic derived from match results.
 *
 * The provider's free tier omits the form string, so recent form, clean sheets
 * and tables "as of" a past matchweek are all computed here from fixtures.
 * Pure functions: same matches in, same table out.
 */
import type { FormResult, Match, Standing } from "./types";
import { isSettled } from "./match-status";

export const FORM_LENGTH = 5;

const FORM_LETTERS_VI: Readonly<Record<FormResult, string>> = { W: "T", D: "H", L: "B" };

/** A form string the way Vietnamese tables write it: T for a win, H for a draw, B for a loss. */
export function formTextVi(form: readonly FormResult[]): string {
  return form.map((result) => FORM_LETTERS_VI[result]).join("");
}

export interface ClubSeasonStats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  cleanSheets: number;
  /** Settled results, oldest first. */
  results: FormResult[];
}

const EMPTY_STATS: ClubSeasonStats = {
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  points: 0,
  cleanSheets: 0,
  results: [],
};

/** Orders matches chronologically; the id breaks ties for simultaneous kickoffs. */
function chronological(a: Match, b: Match): number {
  return Date.parse(a.utcDate) - Date.parse(b.utcDate) || a.id - b.id;
}

/** Settled matches involving the club, oldest first. */
export function resultsFor(matches: readonly Match[], clubId: number): Match[] {
  return matches
    .filter((match) => isSettled(match) && (match.home.id === clubId || match.away.id === clubId))
    .sort(chronological);
}

export function clubStats(matches: readonly Match[], clubId: number): ClubSeasonStats {
  const stats: ClubSeasonStats = { ...EMPTY_STATS, results: [] };
  for (const match of resultsFor(matches, clubId)) {
    const home = match.home.id === clubId;
    const scored = home ? (match.score.home as number) : (match.score.away as number);
    const conceded = home ? (match.score.away as number) : (match.score.home as number);
    const outcome: FormResult = scored > conceded ? "W" : scored < conceded ? "L" : "D";
    stats.played += 1;
    stats.goalsFor += scored;
    stats.goalsAgainst += conceded;
    if (outcome === "W") {
      stats.won += 1;
      stats.points += 3;
    } else if (outcome === "D") {
      stats.drawn += 1;
      stats.points += 1;
    } else {
      stats.lost += 1;
    }
    if (conceded === 0) {
      stats.cleanSheets += 1;
    }
    stats.results.push(outcome);
  }
  return stats;
}

/** The club's last `count` results, oldest first. */
export function recentForm(matches: readonly Match[], clubId: number, count = FORM_LENGTH): FormResult[] {
  return clubStats(matches, clubId).results.slice(-count);
}

export function cleanSheetCount(matches: readonly Match[], clubId: number): number {
  return clubStats(matches, clubId).cleanSheets;
}

export interface TableOptions {
  /** Only count matches from earlier matchdays, giving the table as it stood entering this one. */
  beforeMatchday?: number;
}

function compareRows(a: Standing, b: Standing): number {
  return (
    b.points - a.points ||
    b.goalDifference - a.goalDifference ||
    b.goalsFor - a.goalsFor ||
    a.club.name.localeCompare(b.club.name, "en")
  );
}

/**
 * Builds a full table from settled matches. Clubs are ordered by points, then
 * goal difference, then goals scored; this is a neutral ordering and may differ
 * from an official table where leagues apply head-to-head or other tie-breakers.
 */
export function computeTable(matches: readonly Match[], options: TableOptions = {}): Standing[] {
  const counted = matches.filter(
    (match) =>
      isSettled(match) &&
      (options.beforeMatchday === undefined ||
        (match.matchday !== null && match.matchday < options.beforeMatchday)),
  );

  const clubs = new Map<number, Match["home"]>();
  for (const match of counted) {
    clubs.set(match.home.id, match.home);
    clubs.set(match.away.id, match.away);
  }

  const rows: Standing[] = [];
  for (const club of clubs.values()) {
    const stats = clubStats(counted, club.id);
    rows.push({
      position: 0,
      club,
      played: stats.played,
      won: stats.won,
      drawn: stats.drawn,
      lost: stats.lost,
      goalsFor: stats.goalsFor,
      goalsAgainst: stats.goalsAgainst,
      goalDifference: stats.goalsFor - stats.goalsAgainst,
      points: stats.points,
      form: stats.results.slice(-FORM_LENGTH),
      cleanSheets: stats.cleanSheets,
    });
  }

  rows.sort(compareRows);
  rows.forEach((row, index) => {
    row.position = index + 1;
  });
  return rows;
}
