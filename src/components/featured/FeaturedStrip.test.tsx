import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeaturedMatch } from "@/lib/domain/featured";
import { LIVE_POLL_INTERVAL_MS } from "@/lib/client/use-live-matches";
import type { Match, MatchStatus } from "@/lib/domain/types";
import { FeaturedStrip } from "./FeaturedStrip";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

/** Monday 8 December 2026, ten past the evening kickoff. */
const NOW = Date.parse("2026-12-08T20:10:00Z");

const club = (id: number, shortName: string) => ({ id, name: `${shortName} FC`, shortName, tla: shortName.slice(0, 3).toUpperCase(), crestUrl: `https://crests.football-data.org/${id}.png` });

function match(id: number, league: "PL" | "CL", utcDate: string, status: MatchStatus): Match {
  return {
    id,
    league,
    seasonStartYear: 2026,
    matchday: 6,
    stage: "LEAGUE_STAGE",
    utcDate,
    status,
    lastUpdated: null,
    home: club(id * 2, "Arsenal"),
    away: club(id * 2 + 1, "Bayern"),
    score: status === "TIMED" ? { home: null, away: null } : { home: 0, away: 0 },
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

const hotness = {
  score: 82,
  tier: "must-watch" as const,
  factors: { title: 1, domestic: 1, form: 1, proximity: 1, attack: 1, rivalry: 0, honours: 0, leagueStature: 0 },
  reasons: ["Tranh vé trực tiếp (hạng 1 – hạng 2)"],
};

const entries: FeaturedMatch[] = [
  { league: "CL", match: match(1, "CL", "2026-12-08T20:00:00Z", "IN_PLAY"), hotness },
  { league: "PL", match: match(2, "PL", "2026-12-09T20:00:00Z", "TIMED"), hotness },
];

const leagueNames = { PL: "Ngoại hạng Anh", SA: "Serie A", CL: "Champions League" } as const;

function liveResponse(status: MatchStatus, home: number, away: number): Response {
  return new Response(
    JSON.stringify({ matches: [{ id: 1, status, score: { home, away }, winner: null }], fetchedAt: "2026-12-08T20:11:00.000Z", stale: false }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("FeaturedStrip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows each entry's clubs, competition, verdict, kickoff and link to the match", () => {
    render(<FeaturedStrip entries={entries} renderedAt={NOW} failedLeagues={[]} beyondWindow={false} leagueNames={leagueNames} />);

    // Top-level entries only; the reason chips are list items nested inside each entry.
    const items = Array.from(screen.getByRole("list", { name: "Các trận đấu tâm điểm" }).children) as HTMLElement[];
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Arsenal");
    expect(items[0].textContent).toContain("Champions League");
    expect(items[0].textContent).toContain("Nhất định phải xem");
    expect(items[0].textContent).toContain("Tranh vé trực tiếp (hạng 1 – hạng 2)");
    expect(screen.getAllByRole("link", { name: /Arsenal/ })[0].getAttribute("href")).toBe("/lich-tran/champions-league/tran-dau/1");
  });

  it("updates the live score from the featured endpoint without a reload", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(liveResponse("IN_PLAY", 1, 0));
    vi.stubGlobal("fetch", fetchMock);

    render(<FeaturedStrip entries={entries} renderedAt={NOW} failedLeagues={[]} beyondWindow={false} leagueNames={leagueNames} />);
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/matches/live/featured");
    expect(screen.getByText(/Đang diễn ra · 1–0/)).toBeTruthy();
  });

  it("names a failed competition and keeps showing the others, with a retry", () => {
    render(
      <FeaturedStrip entries={entries} renderedAt={NOW} failedLeagues={["SA"]} beyondWindow={false} leagueNames={leagueNames} />,
    );

    expect(screen.getByText(/Không tải được dữ liệu Serie A/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    const items = Array.from(screen.getByRole("list", { name: "Các trận đấu tâm điểm" }).children) as HTMLElement[];
    expect(items).toHaveLength(2);
  });

  it("says when the strip shows fixtures beyond the window, and stands empty only with nothing at all", () => {
    const first = render(
      <FeaturedStrip entries={entries} renderedAt={NOW} failedLeagues={[]} beyondWindow leagueNames={leagueNames} />,
    );
    expect(first.getByText(/48 giờ tới — đây là những trận gần nhất/)).toBeTruthy();
    first.unmount();

    render(<FeaturedStrip entries={[]} renderedAt={NOW} failedLeagues={[]} beyondWindow={false} leagueNames={leagueNames} />);
    expect(screen.getByText("Chưa có trận nào để đưa lên trang chủ")).toBeTruthy();
  });
});
