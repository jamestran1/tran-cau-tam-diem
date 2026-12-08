import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Club, ClubProfile, Match, MatchStatus, Standing } from "@/lib/domain/types";
import { ClubSummary } from "./ClubSummary";

// The retry button needs the app router, which this test does not mount.
vi.mock("@/components/feedback/RetryButton", () => ({
  RetryButton: () => createElement("button", { type: "button" }, "Thử lại"),
}));

/** Monday 7 December 2026, 16:00 in Vietnam. */
const NOW = Date.parse("2026-12-07T09:00:00Z");

const club = (id: number, shortName: string): Club => ({
  id,
  name: `${shortName} FC`,
  shortName,
  tla: shortName.slice(0, 3).toUpperCase(),
  crestUrl: `https://crests.football-data.org/${id}.png`,
});
const arsenal = club(57, "Arsenal");
const tottenham = club(73, "Tottenham");
const city = club(65, "Man City");
const chelsea = club(61, "Chelsea");

const row: Standing = {
  position: 1,
  club: arsenal,
  played: 14,
  won: 9,
  drawn: 3,
  lost: 2,
  goalsFor: 28,
  goalsAgainst: 12,
  goalDifference: 16,
  points: 30,
  form: ["W", "D", "W", "W", "L"],
  cleanSheets: 6,
};

function match(id: number, home: Club, away: Club, utcDate: string, status: MatchStatus, homeGoals: number | null, awayGoals: number | null): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate,
    status,
    lastUpdated: null,
    home,
    away,
    score: { home: homeGoals, away: awayGoals },
    halfTimeScore: { home: null, away: null },
    winner: homeGoals === null ? null : homeGoals > (awayGoals as number) ? "HOME" : "AWAY",
  };
}

const profile: ClubProfile = {
  ...arsenal,
  venue: "Emirates Stadium",
  founded: 1886,
  clubColors: ["Red", "White"],
  website: null,
  coach: { id: 1, name: "Mikel Arteta" },
  squad: [],
};

function renderSummary(overrides: Partial<Parameters<typeof ClubSummary>[0]> = {}) {
  return render(
    <ClubSummary
      league="PL"
      row={row}
      profile={profile}
      // Newest first, as the view hands them over.
      results={[
        match(1, tottenham, arsenal, "2026-12-06T16:30:00Z", "FINISHED", 1, 0),
        match(2, city, arsenal, "2026-12-03T20:00:00Z", "FINISHED", 2, 2),
      ]}
      fixtures={[match(3, arsenal, chelsea, "2026-12-12T12:30:00Z", "TIMED", null, null)]}
      fetchedAt="2026-12-07T08:00:00.000Z"
      stale={false}
      now={NOW}
      {...overrides}
    />,
  );
}

// A label may sit inside `<abbr>`; its figure is the `<dd>` of the same card.
const stat = (label: string) => screen.getByText(label).closest("div")?.querySelector("dd")?.textContent;
const listUnder = (heading: string) => within(screen.getByRole("heading", { level: 2, name: heading }).parentElement as HTMLElement);

describe("ClubSummary", () => {
  it("shows the club with its crest, league position, points and recent form", () => {
    renderSummary();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Arsenal FC");
    expect(screen.getByRole("img", { name: "Arsenal FC" }).getAttribute("src")).toBe("https://crests.football-data.org/57.png");
    expect(screen.getByText("Hạng 1")).toBeTruthy();
    expect(screen.getByText("30 điểm")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Phong độ: thắng, hòa, thắng, thắng, thua" }).textContent).toBe("THTTB");
  });

  it("lists played, won, drawn, lost, goals, goal difference and clean sheets", () => {
    renderSummary();

    expect(stat("Trận")).toBe("14");
    expect(stat("Thắng")).toBe("9");
    expect(stat("Hòa")).toBe("3");
    expect(stat("Thua")).toBe("2");
    expect(stat("Bàn thắng")).toBe("28");
    expect(stat("Bàn bại")).toBe("12");
    expect(stat("Hiệu số")).toBe("+16");
    expect(stat("Sạch lưới")).toBe("6");
  });

  it("names the ground, the coach and the year of founding when the provider has them", () => {
    renderSummary();
    expect(stat("Sân vận động")).toBe("Emirates Stadium");
    expect(stat("Huấn luyện viên")).toBe("Mikel Arteta");
    expect(stat("Thành lập")).toBe("Năm 1886");

    cleanup();
    renderSummary({ profile: null });
    expect(screen.queryByText("Sân vận động")).toBeNull();
  });

  it("shows recent results from the club's own point of view, newest first", () => {
    renderSummary();

    const links = listUnder("Kết quả gần đây").getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/lich-tran/premier-league/tran-dau/1",
      "/lich-tran/premier-league/tran-dau/2",
    ]);
    // Lost 0–1 away at Tottenham: the club's goals come first, and the result is marked as a loss.
    expect(links[0].getAttribute("aria-label")).toBe("Tottenham FC 1–0 Arsenal FC, vòng 14");
    expect(links[0].textContent).toContain("0–1");
    expect(links[0].textContent).toContain("Sân khách");
    // Drew 2–2 away at Manchester City.
    expect(links[1].textContent).toContain("2–2");
  });

  it("shows what is coming up with the kickoff in Vietnam time", () => {
    renderSummary();

    const link = listUnder("Lịch sắp tới").getByRole("link");
    // 12:30 UTC on Saturday 12 December is 19:30 in Vietnam.
    expect(link.textContent).toContain("19:30");
    expect(link.textContent).toContain("Thứ 7, 12/12");
    expect(link.textContent).toContain("Sân nhà");
    expect(link.getAttribute("href")).toBe("/lich-tran/premier-league/tran-dau/3");
  });

  it("says so when there is nothing to show, and links back to the table", () => {
    renderSummary({ results: [], fixtures: [] });

    expect(screen.getAllByText("Chưa có trận nào.")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Bảng xếp hạng Ngoại hạng Anh/ }).getAttribute("href")).toBe("/bang-xep-hang/premier-league");
  });

  it("carries the stale notice when the figures are not fresh", () => {
    renderSummary({ stale: true });

    expect(screen.getByText(/Dữ liệu có thể chưa được cập nhật/)).toBeTruthy();
    // 08:00 UTC is 15:00 in Vietnam.
    expect(screen.getByText(/15:00 07\/12\/2026/)).toBeTruthy();
  });
});
