import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UNKNOWN_LOCATION } from "./nav-state";
import { LeagueSwitchView } from "./LeagueSwitchView";

function pillNames(): string[] {
  return screen
    .getAllByRole("link")
    .map((link) => link.textContent?.trim() ?? "")
    .filter((name) => name.length > 0);
}

describe("LeagueSwitchView", () => {
  it("shows every configured competition when availability is unknown (the static fallback)", () => {
    render(<LeagueSwitchView location={UNKNOWN_LOCATION} />);

    expect(pillNames()).toEqual(["Ngoại hạng Anh", "Serie A", "Champions League"]);
  });

  it("excludes a competition the data plan cannot read, without touching the others", () => {
    render(<LeagueSwitchView location={UNKNOWN_LOCATION} available={["PL", "SA"]} />);

    expect(pillNames()).toEqual(["Ngoại hạng Anh", "Serie A"]);
    expect(screen.queryByText("Champions League")).toBeNull();
  });

  it("links each pill to the section the visitor is in, keeping the round when there is one", () => {
    render(
      <LeagueSwitchView
        location={{ section: "schedule", league: "CL", round: "6", id: null, board: null, articleKey: null }}
        available={["PL", "SA", "CL"]}
      />,
    );

    const pl = screen.getByRole("link", { name: /Ngoại hạng Anh/ });
    const cl = screen.getByRole("link", { name: /Champions League/ });
    expect(pl.getAttribute("href")).toBe("/lich-tran/premier-league/6");
    expect(cl.getAttribute("href")).toBe("/lich-tran/champions-league/6");
    expect(cl.getAttribute("aria-current")).toBe("page");
  });
});
