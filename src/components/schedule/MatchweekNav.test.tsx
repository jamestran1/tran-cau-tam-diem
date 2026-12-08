import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Match, MatchStatus } from "@/lib/domain/types";
import { MatchList } from "./MatchList";
import { MatchweekNav } from "./MatchweekNav";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const club = (id: number, shortName: string) => ({ id, name: `${shortName} FC`, shortName, tla: shortName.slice(0, 3).toUpperCase(), crestUrl: `https://crests.football-data.org/${id}.png` });

function cupMatch(
  id: number,
  stage: string,
  utcDate: string,
  homeId: number,
  awayId: number,
  status: MatchStatus = "TIMED",
): Match {
  return {
    id,
    league: "CL",
    seasonStartYear: 2026,
    matchday: null,
    stage,
    utcDate,
    status,
    lastUpdated: null,
    home: club(homeId, `Home${homeId}`),
    away: club(awayId, `Away${awayId}`),
    score: status === "FINISHED" ? { home: 2, away: 1 } : { home: null, away: null },
    halfTimeScore: { home: null, away: null },
    winner: status === "FINISHED" ? "HOME" : null,
  };
}

/** A quarter-final tie, both legs published, plus a single-leg semi-final. */
const PUBLISHED_KNOCKOUT = [
  cupMatch(1, "QUARTER_FINALS", "2027-04-07T19:00:00Z", 10, 20),
  cupMatch(2, "QUARTER_FINALS", "2027-04-14T19:00:00Z", 20, 10),
  cupMatch(3, "SEMI_FINALS", "2027-05-05T19:00:00Z", 30, 40),
];

const ROUNDS = [
  ...Array.from({ length: 8 }, (_, index) => ({ key: String(index + 1), label: `Vòng ${index + 1}`, hasFixtures: true })),
  { key: "QUARTER_FINALS", label: "Tứ kết", hasFixtures: true },
  { key: "SEMI_FINALS", label: "Bán kết", hasFixtures: true },
];

describe("MatchweekNav with a cup's rounds", () => {
  it("lists the league phase and the published knockout rounds by their Vietnamese names", () => {
    render(<MatchweekNav league="CL" section="schedule" round="QUARTER_FINALS" rounds={ROUNDS} current="QUARTER_FINALS" />);

    const picker = screen.getByLabelText("Vòng đấu");
    const options = Array.from(picker.querySelectorAll("option")).map((option) => option.textContent);
    expect(options[5]).toBe("Vòng 6");
    expect(options[8]).toBe("Tứ kết (hiện tại)");
    expect(options[9]).toBe("Bán kết");
  });

  it("navigates to the chosen round's slug when one is picked", () => {
    render(<MatchweekNav league="CL" section="schedule" round="6" rounds={ROUNDS} current="6" />);

    fireEvent.change(screen.getByLabelText("Vòng đấu"), { target: { value: "SEMI_FINALS" } });

    expect(push).toHaveBeenCalledWith("/lich-tran/champions-league/ban-ket");
  });
});

describe("MatchList with published knockout fixtures", () => {
  it("names the knockout round on every row and labels the two legs of a tie", () => {
    render(<MatchList matches={PUBLISHED_KNOCKOUT} league="CL" now={Date.parse("2027-04-01T12:00:00Z")} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain("Tứ kết");
    expect(rows[0].textContent).toContain("Lượt 1");
    expect(rows[1].textContent).toContain("Lượt 2");
    expect(rows[2].textContent).toContain("Bán kết");
    expect(rows[2].textContent).not.toContain("Lượt");
  });
});
