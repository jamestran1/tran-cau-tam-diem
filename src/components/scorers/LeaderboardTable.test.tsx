import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LastRefreshed } from "@/components/feedback/LastRefreshed";
import { leaderboard } from "@/lib/domain/leaderboard";
import type { PlayerRecord } from "@/lib/domain/types";
import { BoardSwitch, LeaderboardTable } from "./LeaderboardTable";

const club = (id: number, shortName: string) => ({
  id,
  name: `${shortName} FC`,
  shortName,
  tla: shortName.slice(0, 3).toUpperCase(),
  crestUrl: `https://crests.football-data.org/${id}.png`,
});

function player(id: number, name: string, goals: number, assists: number, clubId: number, section: PlayerRecord["section"] = "Offence"): PlayerRecord {
  return { id, name, nationality: null, dateOfBirth: null, section, club: club(clubId, `Club ${clubId}`), goals, assists, penalties: 1, appearances: 14 };
}

const records = [player(1, "Ada", 12, 2, 65), player(2, "Bo", 9, 4, 57, "Midfield"), player(3, "Cy", 9, 1, 61)];

describe("LeaderboardTable", () => {
  it("lists players in order with name, club, position and the numbers the provider keeps", () => {
    render(<LeaderboardTable league="PL" entries={leaderboard(records, "goals")} />);

    const rows = screen.getAllByRole("rowheader");
    expect(rows.map((cell) => within(cell).getByRole("link").getAttribute("aria-label"))).toEqual([
      "Ada, Club 65 FC, Tiền đạo",
      "Bo, Club 57 FC, Tiền vệ",
      "Cy, Club 61 FC, Tiền đạo",
    ]);
    expect(within(rows[0]).getByText("Club 65 · Tiền đạo")).toBeTruthy();

    const numbers = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent));
    expect(numbers).toEqual([
      ["1", "12", "2", "1", "14"],
      ["2", "9", "4", "1", "14"],
      ["2", "9", "1", "1", "14"],
    ]);
  });

  it("names the columns in full for speech and in short on screen", () => {
    render(<LeaderboardTable league="PL" entries={leaderboard(records, "assists")} />);

    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
    for (const name of ["Hạng", "Cầu thủ", "Bàn thắng", "Kiến tạo", "Bàn phạt đền", "Số trận đã đá"]) {
      expect(screen.getByRole("columnheader", { name }), name).toBeTruthy();
    }
    expect(screen.getByRole("columnheader", { name: "Bàn thắng" }).textContent).toBe("Bàn thắngBàn");
    // The assists board is led by assists, not by goals.
    expect(screen.getAllByRole("rowheader").map((cell) => within(cell).getByRole("link").getAttribute("aria-label"))).toEqual([
      "Bo, Club 57 FC, Tiền vệ",
      "Ada, Club 65 FC, Tiền đạo",
      "Cy, Club 61 FC, Tiền đạo",
    ]);
    expect(screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent).slice(1, 3))).toEqual([
      ["9", "4"],
      ["12", "2"],
      ["9", "1"],
    ]);
  });
});

describe("BoardSwitch", () => {
  it("links to both boards and marks the open one", () => {
    render(<BoardSwitch league="SA" board="assists" />);

    const links = within(screen.getByRole("navigation", { name: "Bảng xếp hạng cầu thủ" })).getAllByRole("link");
    expect(links.map((link) => [link.getAttribute("href"), link.textContent, link.getAttribute("aria-current")])).toEqual([
      ["/vua-pha-luong/serie-a/pha-luoi", "Vua phá lưới", null],
      ["/vua-pha-luong/serie-a/kien-tao", "Vua kiến tạo", "page"],
    ]);
  });
});

describe("LastRefreshed", () => {
  it("says when the figures were last fetched, with a machine-readable instant", () => {
    const { container } = render(<LastRefreshed fetchedAt="2026-12-06T17:05:00.000Z" />);

    expect(container.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-06T17:05:00.000Z");
    // 17:05 UTC is midnight in Vietnam, on the next day.
    expect(container.textContent).toBe("Cập nhật lần cuối: 00:05 07/12/2026");
  });
});
