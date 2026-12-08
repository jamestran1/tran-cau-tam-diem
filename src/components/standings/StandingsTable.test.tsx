import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Standing } from "@/lib/domain/types";
import { StandingsTable } from "./StandingsTable";

const club = (id: number, shortName: string) => ({
  id,
  name: `${shortName} FC`,
  shortName,
  tla: shortName.slice(0, 3).toUpperCase(),
  crestUrl: `https://crests.football-data.org/${id}.png`,
});

function row(position: number, overrides: Partial<Standing> = {}): Standing {
  return {
    position,
    club: club(100 + position, `Club ${position}`),
    played: 14,
    won: 9,
    drawn: 3,
    lost: 2,
    goalsFor: 28,
    goalsAgainst: 12,
    goalDifference: 16,
    points: 30,
    form: ["W", "D", "L", "W", "W"],
    cleanSheets: 6,
    ...overrides,
  };
}

const standings = (): Standing[] => [
  row(1),
  row(2, { goalDifference: -5, points: 25, form: [] }),
  row(3, { goalDifference: 0, points: 22, form: ["L", "L"] }),
];

describe("StandingsTable", () => {
  it("has a column for every figure the spec asks for", () => {
    render(<StandingsTable league="PL" standings={standings()} />);

    expect(screen.getByRole("table", { name: "Bảng xếp hạng" })).toBeTruthy();
    // Abbreviations are spelled out for speech; the short form is what the eye reads.
    expect(screen.getAllByRole("columnheader")).toHaveLength(10);
    for (const name of ["Câu lạc bộ", "Số trận đã đá", "Thắng", "Hòa", "Thua", "Bàn thắng", "Bàn bại", "Hiệu số", "Điểm", "Phong độ"]) {
      expect(screen.getByRole("columnheader", { name }), name).toBeTruthy();
    }
    expect(screen.getByRole("columnheader", { name: "Thắng" }).textContent).toBe("ThắngT");
  });

  it("shows every club with its position and crest, linking to its season", () => {
    render(<StandingsTable league="SA" standings={standings()} />);

    const rows = screen.getAllByRole("rowheader");
    expect(rows).toHaveLength(3);
    // Position, club and (for phones) the points travel together in the sticky cell.
    expect(rows.map((cell) => within(cell).getByText(/Club \d/).textContent)).toEqual(["Club 1", "Club 2", "Club 3"]);
    expect(rows.map((cell) => [...cell.querySelectorAll("span.tnum")].map((span) => span.textContent).join(","))).toEqual(["1,30", "2,25", "3,22"]);
    // The crest next to the name is decorative, so it carries no role: look for it directly.
    expect(rows.map((cell) => cell.querySelector("img")?.getAttribute("src"))).toEqual([
      "https://crests.football-data.org/101.png",
      "https://crests.football-data.org/102.png",
      "https://crests.football-data.org/103.png",
    ]);
    expect(rows.map((cell) => within(cell).getByRole("link").getAttribute("href"))).toEqual([
      "/doi-bong/serie-a/101",
      "/doi-bong/serie-a/102",
      "/doi-bong/serie-a/103",
    ]);
  });

  it("fills in played, won, drawn, lost, goals, goal difference with its sign, and points", () => {
    render(<StandingsTable league="PL" standings={standings()} />);

    const cells = screen.getAllByRole("row").slice(1).map((tableRow) => within(tableRow).getAllByRole("cell").map((cell) => cell.textContent));
    expect(cells.map((values) => values.slice(0, 8))).toEqual([
      ["14", "9", "3", "2", "28", "12", "+16", "30"],
      ["14", "9", "3", "2", "28", "12", "−5", "25"],
      ["14", "9", "3", "2", "28", "12", "0", "22"],
    ]);
  });

  it("shows the recent form as wins, draws and losses, and a dash when none is known", () => {
    render(<StandingsTable league="PL" standings={standings()} />);

    const forms = screen.getAllByRole("row").slice(1).map((tableRow) => within(tableRow).getAllByRole("cell").at(-1)?.textContent);
    expect(forms).toEqual(["THBTT", "—", "BB"]);
    expect(screen.getByRole("img", { name: "Phong độ: thắng, hòa, thua, thắng, thắng" })).toBeTruthy();
  });

  it("keeps a league table free of zones and their legend", () => {
    render(<StandingsTable league="PL" standings={standings()} />);

    expect(screen.queryByText(/đi thẳng vòng 1\/8/)).toBeNull();
    for (const cell of screen.getAllByRole("rowheader")) {
      expect(cell.className).not.toMatch(/border-l-accent|border-l-warm/);
    }
  });

  it("marks a cup's qualification zones and explains them in a legend", () => {
    const cupTable = Array.from({ length: 36 }, (_, index) => row(index + 1));
    render(<StandingsTable league="CL" standings={cupTable} />);

    const rows = screen.getAllByRole("rowheader");
    expect(rows).toHaveLength(36);
    // Top 8 carry the direct-qualification edge, 9–24 the play-off edge, 25+ none.
    expect(rows.slice(0, 8).every((cell) => cell.className.includes("border-l-accent"))).toBe(true);
    expect(rows.slice(8, 24).every((cell) => cell.className.includes("border-l-warm"))).toBe(true);
    expect(rows.slice(24).every((cell) => !cell.className.includes("border-l-accent") && !cell.className.includes("border-l-warm"))).toBe(true);

    const legend = screen.getByText("1–8: đi thẳng vòng 1/8").closest("p");
    expect(legend?.textContent).toContain("9–24: vào vòng play-off");
    expect(legend?.textContent).toContain("25 trở đi: bị loại");
  });
});
