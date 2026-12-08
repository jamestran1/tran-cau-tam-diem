import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../../tests/helpers/fixtures";
import type { MatchStatus } from "@/lib/domain/types";
import { STATUS_LABELS_VI } from "@/lib/domain/match-status";
import { isLeagueCode } from "@/lib/domain/leagues";
import { ProviderError } from "./errors";
import {
  mapClubProfile,
  mapLeague,
  mapMatch,
  mapMatchStatus,
  mapPlayerRecord,
  mapScore,
  mapScorers,
  mapSeason,
  mapStandingsRows,
  mapWinner,
  parseFormString,
  seasonStartYear,
} from "./mappers";
import type { FdMatch, FdMatchesResponse, FdScorersResponse, FdStandingsResponse, FdTeamResponse } from "./wire";

const matchdayPl = loadFixture<FdMatchesResponse>("competitions-PL-matches-matchday-14.json");
const matchdaySa = loadFixture<FdMatchesResponse>("competitions-SA-matches-matchday-14.json");
const matchdayCl = loadFixture<FdMatchesResponse>("competitions-CL-matches-matchday-6.json");
const seasonSample = loadFixture<FdMatchesResponse>("competitions-PL-matches-matchdays-1-3.json");
const standingsPl = loadFixture<FdStandingsResponse>("competitions-PL-standings.json");
const standingsCl = loadFixture<FdStandingsResponse>("competitions-CL-standings.json");
const scorersCl = loadFixture<FdScorersResponse>("competitions-CL-scorers.json");
const scorersPl = loadFixture<FdScorersResponse>("competitions-PL-scorers.json");
const teamArsenal = loadFixture<FdTeamResponse>("teams-57.json");

const PROVIDER_STATUSES = [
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
] as const satisfies readonly MatchStatus[];

const ALL_STATUSES: readonly MatchStatus[] = [...PROVIDER_STATUSES, "UNKNOWN"];

function rawMatch(id: number): FdMatch {
  const match = matchdayPl.matches?.find((candidate) => candidate.id === id);
  if (!match) {
    throw new Error(`match ${id} missing from the recorded fixture`);
  }
  return match;
}

describe("mapMatchStatus", () => {
  it("passes every provider status through unchanged", () => {
    for (const status of PROVIDER_STATUSES) {
      expect(mapMatchStatus(status)).toBe(status);
    }
  });

  it("degrades statuses it does not know to UNKNOWN", () => {
    expect(mapMatchStatus("SOMETHING_NEW")).toBe("UNKNOWN");
    expect(mapMatchStatus(null)).toBe("UNKNOWN");
    expect(mapMatchStatus(undefined)).toBe("UNKNOWN");
  });

  it("has a Vietnamese label for every status, including UNKNOWN", () => {
    for (const status of ALL_STATUSES) {
      expect(STATUS_LABELS_VI[status].length).toBeGreaterThan(0);
    }
  });
});

describe("mapWinner", () => {
  it("translates the provider's winner codes", () => {
    expect(mapWinner("HOME_TEAM")).toBe("HOME");
    expect(mapWinner("AWAY_TEAM")).toBe("AWAY");
    expect(mapWinner("DRAW")).toBe("DRAW");
    expect(mapWinner(null)).toBeNull();
    expect(mapWinner("SOMETHING_ELSE")).toBeNull();
  });
});

describe("mapScore", () => {
  it("keeps numbers and turns missing goals into null", () => {
    expect(mapScore({ home: 3, away: 0 })).toEqual({ home: 3, away: 0 });
    expect(mapScore({ home: 0, away: null })).toEqual({ home: 0, away: null });
    expect(mapScore(null)).toEqual({ home: null, away: null });
  });
});

describe("mapMatch", () => {
  it("maps a finished match with score, half-time score and winner", () => {
    const match = mapMatch(rawMatch(560676), "PL");

    expect(match).toMatchObject({
      id: 560676,
      league: "PL",
      seasonStartYear: 2026,
      matchday: 14,
      utcDate: "2026-12-05T12:30:00Z",
      status: "FINISHED",
      lastUpdated: rawMatch(560676).lastUpdated,
      score: { home: 3, away: 0 },
      halfTimeScore: { home: 1, away: 0 },
      winner: "HOME",
    });
  });

  it("keeps the running score of a match in play", () => {
    const raw = matchdayPl.matches?.find((candidate) => candidate.status === "IN_PLAY");
    const match = mapMatch(raw ?? rawMatch(560676), "PL");

    expect(match.status).toBe("IN_PLAY");
    expect(match.score.home).toBe(raw?.score?.fullTime?.home ?? null);
    expect(match.score.away).toBe(raw?.score?.fullTime?.away ?? null);
  });

  it("leaves the score empty for a match that has not started", () => {
    const match = mapMatch(rawMatch(560672), "PL");

    expect(match.status).toBe("TIMED");
    expect(match.score).toEqual({ home: null, away: null });
    expect(match.winner).toBeNull();
  });

  it("maps both clubs with their names, abbreviations and crests", () => {
    const match = mapMatch(rawMatch(560676), "PL");

    expect(match.home).toEqual({
      id: 61,
      name: "Chelsea FC",
      shortName: "Chelsea",
      tla: "CHE",
      crestUrl: "https://crests.football-data.org/61.png",
    });
    expect(match.away).toEqual({
      id: 64,
      name: "Liverpool FC",
      shortName: "Liverpool",
      tla: "LIV",
      crestUrl: "https://crests.football-data.org/64.png",
    });
  });

  it("maps every recorded match of both leagues with a league code and crests", () => {
    const listings: Array<[FdMatchesResponse, "PL" | "SA"]> = [
      [matchdayPl, "PL"],
      [matchdaySa, "SA"],
      [seasonSample, "PL"],
    ];
    let mapped = 0;
    for (const [listing, league] of listings) {
      for (const raw of listing.matches ?? []) {
        const match = mapMatch(raw, league);
        expect(match.id).toBe(raw.id);
        expect(match.league).toBe(league);
        expect(isLeagueCode(match.league)).toBe(true);
        expect(match.status).not.toBe("UNKNOWN");
        expect(match.home.id).not.toBe(match.away.id);
        expect(match.home.crestUrl).toMatch(/^https:\/\/crests\.football-data\.org\//);
        expect(match.away.crestUrl).toMatch(/^https:\/\/crests\.football-data\.org\//);
        mapped += 1;
      }
    }
    expect(mapped).toBe(50);
  });
});

describe("mapMatch stage (cup competitions)", () => {
  const rawLeagueStage = matchdayCl.matches?.[0];
  if (!rawLeagueStage) {
    throw new Error("the recorded CL fixture holds no match");
  }

  it("carries the league-phase stage and matchday of a recorded Champions League matchday", () => {
    const match = mapMatch(rawLeagueStage, "CL");

    expect(match.league).toBe("CL");
    expect(match.stage).toBe("LEAGUE_STAGE");
    expect(match.matchday).toBe(6);
  });

  it("passes a knockout stage through, next to or instead of a matchday", () => {
    const knockout = mapMatch({ ...rawLeagueStage, matchday: null, stage: "QUARTER_FINALS" }, "CL");
    const both = mapMatch({ ...rawLeagueStage, matchday: 9, stage: "SEMI_FINALS" }, "CL");

    expect(knockout.stage).toBe("QUARTER_FINALS");
    expect(knockout.matchday).toBeNull();
    expect(both.stage).toBe("SEMI_FINALS");
    expect(both.matchday).toBe(9);
  });

  it("tolerates a stage it does not know and a missing one", () => {
    const unknown = mapMatch({ ...rawLeagueStage, stage: "SOMETHING_NEW_STAGE" }, "CL");
    const missing = mapMatch({ ...rawLeagueStage, stage: null }, "CL");

    expect(unknown.stage).toBe("SOMETHING_NEW_STAGE");
    expect(missing.stage).toBeNull();
  });
});

describe("mapStandingsRows", () => {
  const noExtras = () => ({ form: [], cleanSheets: 0 });

  it("keeps the official order and every column of the leader", () => {
    const [leader] = mapStandingsRows(standingsPl, noExtras);

    expect(standingsPl.standings[0].table?.[0].form).toBeNull();
    expect(leader).toEqual({
      position: 1,
      club: { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crestUrl: "https://crests.football-data.org/57.png" },
      played: 13,
      won: 9,
      drawn: 3,
      lost: 1,
      goalsFor: 20,
      goalsAgainst: 10,
      goalDifference: 10,
      points: 30,
      form: [],
      cleanSheets: 0,
    });
  });

  it("returns one row per club in the official order", () => {
    const rows = mapStandingsRows(standingsPl, noExtras);

    expect(rows).toHaveLength(20);
    expect(rows.map((row) => row.position)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
    expect(new Set(rows.map((row) => row.club.id)).size).toBe(20);
  });

  it("maps a 36-row Champions League league-phase table, columns and all", () => {
    const rows = mapStandingsRows(standingsCl, noExtras);

    expect(rows).toHaveLength(36);
    expect(rows.map((row) => row.position)).toEqual(Array.from({ length: 36 }, (_, index) => index + 1));
    // Every club has played the five finished matchdays of the league phase so far.
    expect(rows.every((row) => row.played === 5)).toBe(true);
    // The leader: Real Madrid, five wins, 15 points, top of the direct-qualification zone.
    expect(rows[0]).toMatchObject({
      club: { name: "Real Madrid CF", tla: "RMA" },
      played: 5,
      won: 5,
      drawn: 0,
      lost: 0,
      goalsFor: 18,
      goalsAgainst: 8,
      goalDifference: 10,
      points: 15,
    });
    // The cup sends no form string; the enrichment layer computes form from the season's results instead.
    expect(standingsCl.standings[0].table?.[0].form).toBeNull();
  });

  it("takes form and clean sheets from the caller, since the provider sends none", () => {
    const rows = mapStandingsRows(standingsPl, (teamId) => ({ form: teamId === 57 ? ["W", "W"] : [], cleanSheets: 7 }));

    expect(rows[0].form).toEqual(["W", "W"]);
    expect(rows[0].cleanSheets).toBe(7);
    expect(rows[1].form).toEqual([]);
  });

  it("reads only the overall table", () => {
    const split = {
      ...standingsPl,
      standings: [
        { stage: "REGULAR_SEASON", type: "HOME", group: null, table: standingsPl.standings[0].table?.slice(0, 3) ?? [] },
        standingsPl.standings[0],
      ],
    };

    expect(mapStandingsRows(split, noExtras)).toHaveLength(20);
  });
});

describe("mapPlayerRecord", () => {
  it("maps goals, club and the playing section", () => {
    const barry = scorersPl.scorers?.find((scorer) => scorer.player.name === "Thierno Barry");
    const player = mapPlayerRecord(barry ?? (scorersPl.scorers?.[0] as NonNullable<typeof barry>));

    expect(player).toMatchObject({
      name: "Thierno Barry",
      section: "Offence",
      nationality: "France",
      goals: 7,
      assists: 2,
      penalties: 0,
      appearances: 14,
      club: { id: 62, shortName: "Everton", tla: "EVE", crestUrl: "https://crests.football-data.org/62.png" },
    });
  });

  it("turns the nulls the provider sends for unrecorded numbers into zeros", () => {
    const haaland = scorersPl.scorers?.[0];
    const player = mapPlayerRecord(haaland as NonNullable<typeof haaland>);

    expect(haaland?.assists).toBeNull();
    expect(player.assists).toBe(0);
    expect(player.penalties).toBe(1);
    expect(player.appearances).toBe(14);
  });

  it("drops a playing section it does not recognise", () => {
    const base = scorersPl.scorers?.[0] as NonNullable<FdScorersResponse["scorers"]>[number];
    const player = mapPlayerRecord({ ...base, player: { ...base.player, section: "Playmaker" } });

    expect(player.section).toBeNull();
  });
});

describe("mapScorers", () => {
  it("orders players by goals, then assists, then name", () => {
    const players = mapScorers(scorersPl);

    expect(players.map((player) => player.goals)).toEqual([...players.map((player) => player.goals)].sort((a, b) => b - a));
    for (let index = 1; index < players.length; index += 1) {
      const previous = players[index - 1];
      const current = players[index];
      const ordered =
        previous.goals > current.goals ||
        (previous.goals === current.goals && previous.assists >= current.assists);
      expect(ordered).toBe(true);
    }
  });

  it("maps the Champions League's scorers: every recorded player, best first, a full board on top", () => {
    const players = mapScorers(scorersCl);

    expect(players).toHaveLength(198);
    expect(players[0]).toMatchObject({ name: "Kylian Mbappé", goals: players[0].goals, assists: players[0].assists });
    for (let index = 1; index < players.length; index += 1) {
      expect(players[index - 1].goals).toBeGreaterThanOrEqual(players[index].goals);
    }
    expect(players.every((player) => player.club.crestUrl !== null)).toBe(true);
  });
});

describe("mapSeason", () => {
  it("derives the league from the competition and the season carried by the matches", () => {
    const season = mapSeason(seasonSample, "PL");

    expect(season.league).toEqual({
      code: "PL",
      slug: "premier-league",
      name: "Premier League",
      nameVi: "Ngoại hạng Anh",
      emblemUrl: "https://crests.football-data.org/PL.png",
      seasonStartYear: 2026,
      currentMatchday: 14,
    });
    expect(season.matches).toHaveLength(30);
  });

  it("keeps the Serie A emblem the provider actually reports", () => {
    const season = mapSeason(matchdaySa, "SA");

    expect(season.league.code).toBe("SA");
    expect(season.league.emblemUrl).toBe("https://crests.football-data.org/c111.png");
  });

  it("falls back to the season filter when the listing is empty", () => {
    const season = mapSeason({ competition: seasonSample.competition, filters: { season: "2026" }, matches: [] }, "PL");

    expect(season.matches).toEqual([]);
    expect(season.league.seasonStartYear).toBe(2026);
    expect(season.league.currentMatchday).toBeNull();
  });

  it("rejects a listing for a competition that was not requested", () => {
    const foreign: FdMatchesResponse = {
      ...seasonSample,
      competition: { id: 2002, name: "Bundesliga", code: "BL1", emblem: null },
    };

    expect(() => mapSeason(foreign, "PL")).toThrow(ProviderError);
    expect(() => mapSeason(foreign, "PL")).toThrow(/BL1/);
  });

  it("rejects a listing that names no competition with a provider error, not a crash", () => {
    const anonymous: FdMatchesResponse = { ...seasonSample };
    delete anonymous.competition;

    expect(() => mapSeason(anonymous, "PL")).toThrow(ProviderError);
    expect(() => mapSeason(anonymous, "PL")).toThrow(/competition none/);
  });
});

describe("mapLeague", () => {
  it("falls back to the bundled emblem when the provider has none", () => {
    const league = mapLeague({ id: 2019, name: "Serie A", code: "SA", emblem: null }, { id: 1, startDate: "2026-08-23", endDate: null, currentMatchday: 3 });

    expect(league?.emblemUrl).toBe("https://crests.football-data.org/c111.png");
    expect(league?.currentMatchday).toBe(3);
    expect(mapLeague({ id: 1, name: "Other", code: "XX", emblem: null }, { id: 1, startDate: null, endDate: null, currentMatchday: null })).toBeNull();
  });
});

describe("mapClubProfile", () => {
  it("maps venue, colours, coach and squad sections", () => {
    const profile = mapClubProfile(teamArsenal);

    expect(profile).toMatchObject({ id: 57, name: "Arsenal FC", tla: "ARS", crestUrl: "https://crests.football-data.org/57.png" });
    expect(profile.venue).toBe("Emirates Stadium");
    expect(profile.clubColors).toEqual(["Red", "White"]);
    expect(profile.coach?.name).toBe("Mikel Arteta");
    expect(profile.squad).toHaveLength(teamArsenal.squad?.length ?? 0);
    expect(profile.squad.map((player) => player.position)).toEqual(teamArsenal.squad?.map((player) => player.position));
  });

  it("keeps only sections it recognises and blanks out empty fields", () => {
    const profile = mapClubProfile({ ...teamArsenal, venue: "  ", clubColors: "Sky Blue / White", squad: [{ id: 1, name: "A", position: "Midfield", dateOfBirth: null, nationality: null }, { id: 2, name: "B", position: "Libero", dateOfBirth: null, nationality: null }] });

    expect(profile.venue).toBeNull();
    expect(profile.clubColors).toEqual(["Sky Blue", "White"]);
    expect(profile.squad.map((player) => player.position)).toEqual(["Midfield", null]);
  });
});

describe("parseFormString", () => {
  it("reads a provider form string oldest first and ignores junk", () => {
    expect(parseFormString("W,D,L,w")).toEqual(["W", "D", "L", "W"]);
    expect(parseFormString(null)).toEqual([]);
    expect(parseFormString("")).toEqual([]);
  });
});

describe("seasonStartYear", () => {
  it("prefers the season start date", () => {
    expect(seasonStartYear({ startDate: "2026-08-21" })).toBe(2026);
  });

  it("infers the start year from a date inside the season otherwise", () => {
    expect(seasonStartYear({ startDate: null }, "2027-01-15T20:00:00Z")).toBe(2026);
    expect(seasonStartYear({ startDate: null }, "2026-08-21T14:00:00Z")).toBe(2026);
  });
});
