import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MatchDetailView } from "@/components/schedule/MatchDetailView";
import { MatchList } from "@/components/schedule/MatchList";
import { ClubSummary } from "@/components/club/ClubSummary";
import { HotnessRanking } from "@/components/hotness/HotnessRanking";
import { LeaderboardTable } from "@/components/scorers/LeaderboardTable";
import { StandingsTable } from "@/components/standings/StandingsTable";
import { leaderboard } from "@/lib/domain/leaderboard";
import { rankMatches } from "@/lib/domain/hotness";
import { computeTable } from "@/lib/domain/standings";
import type { Club, Match, Standing } from "@/lib/domain/types";

// The club page offers a retry when its data is stale; the router behind it is not installed here.
vi.mock("@/components/feedback/RetryButton", () => ({ RetryButton: () => null }));

function club(id: number, shortName: string): Club {
  return { id, name: `${shortName} FC`, shortName, tla: shortName.slice(0, 3).toUpperCase(), crestUrl: `https://crests.football-data.org/${id}.png` };
}

const ARSENAL = club(57, "Arsenal");
const CHELSEA = club(61, "Chelsea");
const TOTTENHAM = club(73, "Tottenham");
const BRENTFORD = club(402, "Brentford");

function match(id: number, home: Club, away: Club, kickoff = "2026-12-12T20:00:00Z"): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 16,
    stage: "LEAGUE_STAGE",
    utcDate: kickoff,
    status: "TIMED",
    lastUpdated: null,
    home,
    away,
    score: { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

const matches = [match(1, ARSENAL, CHELSEA), match(2, TOTTENHAM, BRENTFORD, "2026-12-13T14:00:00Z")];

/** The addresses of every image under an element, as the provider wrote them (`next/image` keeps them in `src`). */
function imagesOf(element: HTMLElement): string[] {
  return [...element.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? ""));
}

const crestOf = (of: Club, element: HTMLElement) => imagesOf(element).filter((src) => src.endsWith(`/${of.id}.png`)).length;
const leagueLogosIn = (element: HTMLElement) => imagesOf(element).filter((src) => /\/(PL|c111)\.png$/.test(src)).length;

describe("club crests and league logos", () => {
  it("appear on every entry of the schedule: both clubs' crests and the league's logo", () => {
    const { container } = render(<MatchList matches={matches} league="PL" />);
    const rows = container.querySelectorAll<HTMLElement>("li");
    expect(rows).toHaveLength(2);
    const pairs = [
      [ARSENAL, CHELSEA],
      [TOTTENHAM, BRENTFORD],
    ];
    pairs.forEach(([home, away], index) => {
      expect(crestOf(home, rows[index])).toBeGreaterThan(0);
      expect(crestOf(away, rows[index])).toBeGreaterThan(0);
      expect(leagueLogosIn(rows[index])).toBe(1);
    });
  });

  it("appear on every entry of the hotness ranking", () => {
    const table = computeTable([
      { ...matches[0], status: "FINISHED", score: { home: 2, away: 1 }, winner: "HOME" },
    ]);
    const ranked = rankMatches(matches, table);
    const { container } = render(<HotnessRanking league="PL" ranked={ranked} />);
    const rows = [...container.querySelectorAll<HTMLElement>("ol > li")];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(imagesOf(row).filter((src) => /\/\d+\.png$/.test(src)).length).toBeGreaterThanOrEqual(2);
      expect(leagueLogosIn(row)).toBe(1);
    }
  });

  it("appear on the match page: both clubs' crests and the league's logo", () => {
    const { container } = render(
      <MatchDetailView match={matches[0]} league="PL" emblemUrl={null} venue={null} fetchedAt="2026-12-06T19:00:00Z" stale={false} now={0} />,
    );
    expect(crestOf(ARSENAL, container)).toBeGreaterThan(0);
    expect(crestOf(CHELSEA, container)).toBeGreaterThan(0);
    expect(leagueLogosIn(container)).toBe(1);
    // And the page has a heading of its own, naming the match, that every other page type also has.
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Arsenal FC – Chelsea FC, vòng 16 Ngoại hạng Anh");
  });

  it("appear on every row of the league table", () => {
    const standings = computeTable([{ ...matches[0], status: "FINISHED", score: { home: 2, away: 1 }, winner: "HOME" }]);
    const { container } = render(<StandingsTable league="PL" standings={standings} />);
    const rows = [...container.querySelectorAll<HTMLElement>("tbody tr")];
    expect(standings.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) {
      expect(imagesOf(row).filter((src) => /\/\d+\.png$/.test(src)).length).toBe(1);
    }
  });

  it("appear on every row of a leaderboard, beside each player's club", () => {
    const records = [
      { id: 1, name: "Ada", nationality: null, dateOfBirth: null, section: "Offence" as const, club: ARSENAL, goals: 12, assists: 2, penalties: 1, appearances: 14 },
      { id: 2, name: "Bo", nationality: null, dateOfBirth: null, section: "Midfield" as const, club: CHELSEA, goals: 9, assists: 4, penalties: 0, appearances: 14 },
    ];
    const { container } = render(<LeaderboardTable league="PL" entries={leaderboard(records, "goals")} />);
    const rows = [...container.querySelectorAll<HTMLElement>("tbody tr")];
    expect(rows).toHaveLength(2);
    expect(crestOf(ARSENAL, rows[0])).toBe(1);
    expect(crestOf(CHELSEA, rows[1])).toBe(1);
  });

  it("appear on the club page: the club's crest, its league's logo, and a crest for every opponent listed", () => {
    const finished: Match = { ...matches[1], status: "FINISHED", score: { home: 1, away: 0 }, winner: "HOME" };
    const standings: Standing[] = computeTable([finished]);
    const tottenham = standings.find((row) => row.club.id === TOTTENHAM.id)!;
    const { container } = render(
      <ClubSummary
        league="PL"
        row={tottenham}
        profile={null}
        results={[finished]}
        fixtures={[matches[1]]}
        fetchedAt="2026-12-06T19:00:00Z"
        stale={false}
        now={0}
      />,
    );
    expect(within(container).getByRole("heading", { level: 1 }).textContent).toBe("Tottenham FC");
    expect(crestOf(TOTTENHAM, container)).toBeGreaterThanOrEqual(1);
    expect(crestOf(BRENTFORD, container)).toBeGreaterThanOrEqual(1);
    expect(leagueLogosIn(container)).toBeGreaterThanOrEqual(1);
  });
});
