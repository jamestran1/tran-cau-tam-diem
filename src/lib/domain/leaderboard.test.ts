import { describe, expect, it } from "vitest";
import type { PlayerRecord } from "./types";
import { LEADERBOARD_SIZE, leaderboard, playerSectionLabelVi } from "./leaderboard";

const club = (id: number) => ({ id, name: `Club ${id} FC`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function player(id: number, name: string, goals: number, assists: number, clubId = 1): PlayerRecord {
  return {
    id,
    name,
    nationality: null,
    dateOfBirth: null,
    section: "Offence",
    club: club(clubId),
    goals,
    assists,
    penalties: 0,
    appearances: 10,
  };
}

describe("leaderboard", () => {
  it("lists the goals board best first, with assists and then the name settling ties", () => {
    const records = [
      player(1, "Ada", 8, 2),
      player(2, "Bo", 12, 1),
      player(3, "Cy", 12, 4),
      player(4, "Dee", 12, 4),
      player(5, "Ee", 0, 9),
    ];

    expect(leaderboard(records, "goals").map(({ player: { name } }) => name)).toEqual(["Cy", "Dee", "Bo", "Ada"]);
  });

  it("lists the assists board best first and leaves out everyone without an assist", () => {
    const records = [
      player(1, "Ada", 8, 0),
      player(2, "Bo", 12, 1),
      player(3, "Cy", 3, 6),
      player(4, "Dee", 5, 6),
      player(5, "Ee", 0, 9),
    ];

    const board = leaderboard(records, "assists");

    expect(board.map(({ player: { name } }) => name)).toEqual(["Ee", "Dee", "Cy", "Bo"]);
    expect(board.map(({ player: { goals } }) => goals)).not.toContain(8);
  });

  it("gives players level on the board's own number the same rank", () => {
    const records = [player(1, "Ada", 12, 0), player(2, "Bo", 12, 2), player(3, "Cy", 9, 5), player(4, "Dee", 9, 1), player(5, "Ee", 4, 0)];

    expect(leaderboard(records, "goals").map(({ rank }) => rank)).toEqual([1, 1, 3, 3, 5]);
  });

  it("keeps the board to its size", () => {
    const records = Array.from({ length: 40 }, (_, index) => player(index, `P${index}`, 40 - index, 0));

    expect(leaderboard(records, "goals")).toHaveLength(LEADERBOARD_SIZE);
    expect(leaderboard(records, "goals", 3)).toHaveLength(3);
  });

  it("is empty without records or without anyone on the board", () => {
    expect(leaderboard([], "goals")).toEqual([]);
    expect(leaderboard([player(1, "Ada", 5, 0)], "assists")).toEqual([]);
  });

  it("names the positions the provider uses in Vietnamese", () => {
    expect(playerSectionLabelVi("Goalkeeper")).toBe("Thủ môn");
    expect(playerSectionLabelVi("Defence")).toBe("Hậu vệ");
    expect(playerSectionLabelVi("Midfield")).toBe("Tiền vệ");
    expect(playerSectionLabelVi("Offence")).toBe("Tiền đạo");
    expect(playerSectionLabelVi(null)).toBe("Chưa rõ vị trí");
  });
});
