import { cleanup, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { rankMatches } from "@/lib/domain/hotness";
import type { FormResult, Match, MatchStatus, Standing } from "@/lib/domain/types";
import { HotnessRanking } from "./HotnessRanking";

const club = (id: number) => ({ id, name: `Club ${id} FC`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: `https://crests.football-data.org/${id}.png` });

/** A full league of steady mid-table sides: position is what tells them apart. */
function table(overrides: (position: number) => Partial<Standing> = () => ({})): Standing[] {
  return Array.from({ length: 20 }, (_, index) => {
    const position = index + 1;
    return {
      position,
      club: club(position),
      played: 10,
      won: 5,
      drawn: 3,
      lost: 2,
      goalsFor: 15,
      goalsAgainst: 10,
      goalDifference: 5,
      points: 18,
      form: ["W", "W", "D", "W", "L"],
      cleanSheets: 2,
      ...overrides(position),
    };
  });
}

/** A seeded matchweek, listed in no particular order on purpose. */
function matchweek(): Match[] {
  const fixture = (id: number, homeId: number, awayId: number, status: MatchStatus = "TIMED"): Match => ({
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 15,
    stage: "LEAGUE_STAGE",
    utcDate: "2026-12-12T08:00:00Z",
    status,
    lastUpdated: null,
    home: club(homeId),
    away: club(awayId),
    score: status === "FINISHED" ? { home: 3, away: 0 } : { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: status === "FINISHED" ? "HOME" : null,
  });
  // Seventh against twentieth is the dud of the round: no stakes, far apart.
  return [fixture(1, 10, 11), fixture(2, 1, 2), fixture(3, 5, 6), fixture(4, 18, 19), fixture(5, 7, 20)];
}

const NOW = Date.parse("2026-12-10T09:00:00Z");

describe("HotnessRanking", () => {
  it("lists the matches hottest first, each with its rank and its score", () => {
    render(<HotnessRanking league="PL" ranked={rankMatches(matchweek(), table())} now={NOW} />);

    const links = within(screen.getByRole("list", { name: "Xếp hạng độ nóng" })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/lich-tran/premier-league/tran-dau/2",
      "/lich-tran/premier-league/tran-dau/3",
      "/lich-tran/premier-league/tran-dau/1",
      "/lich-tran/premier-league/tran-dau/4",
      "/lich-tran/premier-league/tran-dau/5",
    ]);
    // First against second is the hottest; both mid-table pairings score alike and the earlier id goes first.
    expect(within(links[0]).getByText("63")).toBeTruthy();
    expect(within(links[2]).getByText("40")).toBeTruthy();
    // Both clubs are named twice in the markup: once per layout, and the stylesheet picks one.
    expect(within(links[0]).getAllByText("Club 1")).toHaveLength(2);
    expect(within(links[0]).getAllByText("Club 2")).toHaveLength(2);
  });

  it("gives a must-watch verdict and cites the title race when the top two meet", () => {
    const onFire = () => ({ form: ["W", "W", "W", "W", "W"] as FormResult[], goalsFor: 25 });
    render(<HotnessRanking league="PL" ranked={rankMatches([matchweek()[1]], table(onFire))} now={NOW} />);

    const link = screen.getByRole("link");
    expect(within(link).getByText("72")).toBeTruthy();
    expect(within(link).getByText("Nhất định phải xem")).toBeTruthy();
    const reasons = within(link).getAllByRole("listitem").map((item) => item.textContent);
    expect(reasons).toEqual([
      "Tranh vô địch (hạng 1 – hạng 2)",
      "Phong độ: TTTTT – TTTTT",
      "Sát nhau trên bảng (cách 1 bậc)",
      "Hàng công bật lửa (2,5 – 2,5 bàn/trận)",
    ]);
  });

  it("gives the casual verdict to a low-stakes match and says when nothing stands out", () => {
    const dull = () => ({ form: ["L", "L", "L", "L", "L"] as FormResult[], goalsFor: 3 });
    render(<HotnessRanking league="PL" ranked={rankMatches([matchweek()[4]], table(dull))} now={NOW} />);

    const link = screen.getByRole("link");
    expect(within(link).getByText("13")).toBeTruthy();
    expect(within(link).getByText("Xem cho vui")).toBeTruthy();
    expect(within(link).queryByRole("listitem")).toBeNull();
    expect(within(link).getByText("Không có yếu tố nổi bật")).toBeTruthy();
  });

  it("names a derby among the reasons", () => {
    const rivals = table();
    rivals[0] = { ...rivals[0], club: club(57) }; // Arsenal
    rivals[1] = { ...rivals[1], club: club(73) }; // Tottenham Hotspur
    const fixtures = matchweek().map((match) =>
      match.id === 2 ? { ...match, home: club(57), away: club(73) } : match,
    );

    render(<HotnessRanking league="PL" ranked={rankMatches(fixtures, rivals)} now={NOW} />);

    const link = screen.getByRole("link", { name: /Club 57/ });
    expect(within(link).getByText("Derby Bắc London")).toBeTruthy();
  });

  it("shows the result of a finished match and the kickoff of one to come", () => {
    const fixtures = matchweek();
    fixtures[1] = { ...fixtures[1], status: "FINISHED", score: { home: 2, away: 1 }, winner: "HOME" };

    render(<HotnessRanking league="PL" ranked={rankMatches(fixtures, table())} now={NOW} />);

    // 08:00 UTC on Saturday 12 December is 15:00 in Vietnam.
    // The four matches still to come share the kickoff.
    expect(screen.getAllByText(/15:00 · Thứ 7, 12\/12/)).toHaveLength(4);
    expect(screen.getByText(/Hết trận · 2–1/)).toBeTruthy();
  });

  it("renders the same ranking from the same inputs, every time", () => {
    const first = render(<HotnessRanking league="PL" ranked={rankMatches(matchweek(), table())} now={NOW} />).container.innerHTML;
    cleanup();
    const second = render(<HotnessRanking league="PL" ranked={rankMatches([...matchweek()].reverse(), table())} now={NOW} />).container
      .innerHTML;

    expect(second).toBe(first);
  });

  it("explains an empty matchweek instead of showing an empty list", () => {
    render(<HotnessRanking league="PL" ranked={[]} now={NOW} />);

    expect(screen.getByText("Chưa có trận nào để xếp hạng ở vòng này")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
