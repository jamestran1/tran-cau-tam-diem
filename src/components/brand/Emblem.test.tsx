import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Club } from "@/lib/domain/types";
import { Crest } from "./Crest";
import { LeagueLogo } from "./LeagueLogo";

const ARSENAL: Club = { id: 57, name: "Arsenal FC", shortName: "Arsenal", tla: "ARS", crestUrl: "https://crests.football-data.org/57.png" };
/** An address nothing is served from, as when the provider retires a crest. */
const BAD_URL = "https://crests.football-data.org/retired-crest-57.png";

const imagesOf = (container: HTMLElement) => [...container.querySelectorAll("img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? ""));

describe("Crest", () => {
  it("shows the club's crest while it loads, named after the club", () => {
    render(<Crest club={ARSENAL} />);
    const image = screen.getByRole("img", { name: "Arsenal FC" });
    expect(image.tagName).toBe("IMG");
    expect(decodeURIComponent(image.getAttribute("src") ?? "")).toBe(ARSENAL.crestUrl);
  });

  it("replaces a crest that fails to load with the club's initials in the club's colours", () => {
    render(<Crest club={{ ...ARSENAL, crestUrl: BAD_URL }} />);
    fireEvent.error(screen.getByRole("img", { name: "Arsenal FC" }));

    const badge = screen.getByRole("img", { name: "Arsenal FC" });
    expect(badge.tagName).toBe("SPAN");
    expect(badge.textContent).toBe("ARS");
    expect(badge.style.backgroundColor).toBe("rgb(238, 1, 7)");
    expect(badge.style.color).toBe("rgb(255, 255, 255)");
    // The provider's broken image is gone from the page, not merely hidden behind the badge.
    expect(document.body.querySelector("img")).toBeNull();
  });

  it("shows the badge straight away when the club has no crest address", () => {
    const { container } = render(<Crest club={{ ...ARSENAL, crestUrl: null }} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "Arsenal FC" }).textContent).toBe("ARS");
  });

  it("keeps the crest when no error occurs, and sizes it as asked", () => {
    render(<Crest club={ARSENAL} size={28} />);
    const image = screen.getByRole("img", { name: "Arsenal FC" });
    expect(image.style.width).toBe("28px");
    expect(image.style.height).toBe("28px");
  });

  it("is decorative beside a printed name: no accessible name and no tooltip", () => {
    const { container } = render(<Crest club={{ ...ARSENAL, crestUrl: BAD_URL }} alt="" />);
    expect(screen.queryByRole("img")).toBeNull();
    fireEvent.error(container.querySelector("img") as HTMLImageElement);
    const badge = container.querySelector("span") as HTMLSpanElement;
    expect(badge.getAttribute("aria-hidden")).toBe("true");
    expect(badge.getAttribute("aria-label")).toBeNull();
    expect(badge.getAttribute("title")).toBeNull();
  });
});

describe("LeagueLogo", () => {
  it("draws the league's logo on a white tile, because the logo is a dark mark that vanishes on a dark surface", () => {
    const { container } = render(<LeagueLogo league="PL" alt="" />);
    const image = container.querySelector("img") as HTMLImageElement;
    expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain("crests.football-data.org/PL.png");
    // The tile is a class, so it follows the theme, and the logo is inset from its edge.
    expect(image.className).toContain("bg-white");
    expect(image.style.padding).toBe("2px");
    expect(image.style.width).toBe("20px");
  });

  it("prefers the emblem the provider reports over the bundled one", () => {
    const { container } = render(<LeagueLogo league="SA" alt="" emblemUrl="https://crests.football-data.org/c111.png" />);
    expect(imagesOf(container)[0]).toContain("c111.png");
  });

  it("falls back to a badge with the league's code in the league's colours when the logo fails", () => {
    const { container } = render(<LeagueLogo league="SA" emblemUrl="https://crests.football-data.org/retired-league.png" />);
    fireEvent.error(container.querySelector("img") as HTMLImageElement);

    const badge = screen.getByRole("img", { name: "Serie A" });
    expect(badge.textContent).toBe("SA");
    expect(badge.style.backgroundColor).toBe("rgb(11, 47, 107)");
  });
});
