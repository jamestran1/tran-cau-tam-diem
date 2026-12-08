import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Match, MatchStatus } from "@/lib/domain/types";
import { LIVE_POLL_INTERVAL_MS } from "@/lib/client/use-live-matches";
import { LiveMatchList } from "./LiveMatchList";
import { MatchList } from "./MatchList";

/** Saturday 6 December 2026, 21:00 Vietnam time: the match below has just kicked off. */
const NOW = Date.parse("2026-12-06T14:00:30Z");

const club = (id: number, shortName: string) => ({ id, name: `${shortName} FC`, shortName, tla: shortName.slice(0, 3).toUpperCase(), crestUrl: `https://crests.football-data.org/${id}.png` });

function fixture(id: number, status: MatchStatus, home: number | null, away: number | null): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate: "2026-12-06T14:00:00Z",
    status,
    lastUpdated: null,
    home: club(id * 2, "Newcastle"),
    away: club(id * 2 + 1, "Sunderland"),
    score: { home, away },
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

function liveResponse(status: MatchStatus, home: number, away: number, stale = false): Response {
  return new Response(
    JSON.stringify({ matches: [{ id: 1, status, score: { home, away }, winner: null }], fetchedAt: "2026-12-06T14:01:00.000Z", stale }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderLive() {
  return render(
    <LiveMatchList league="PL" round="14" matches={[fixture(1, "IN_PLAY", 0, 0)]} emblemUrl={null} renderedAt={NOW} />,
  );
}

describe("LiveMatchList", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("updates the score without a reload while the match is in play", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(liveResponse("IN_PLAY", 1, 0)).mockResolvedValueOnce(liveResponse("IN_PLAY", 1, 1));
    vi.stubGlobal("fetch", fetchMock);

    renderLive();
    expect(screen.getByText("0–0")).toBeTruthy();
    expect(screen.getByText(/Trận đang diễn ra/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/matches/live?league=PL&matchday=14");
    expect(screen.getByText("1–0")).toBeTruthy();
    expect(screen.queryByText("0–0")).toBeNull();

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(screen.getByText("1–1")).toBeTruthy();
  });

  it("stops polling after the final whistle and keeps the final score", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(liveResponse("FINISHED", 0, 1));
    vi.stubGlobal("fetch", fetchMock);

    renderLive();
    await advance(LIVE_POLL_INTERVAL_MS);

    expect(screen.getByText("0–1")).toBeTruthy();
    expect(screen.getAllByText("Hết trận").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Trận đang diễn ra/)).toBeNull();

    await advance(5 * LIVE_POLL_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("0–1")).toBeTruthy();
  });

  it("tells the reader when the provider is behind and the scores come from the server's cache", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(liveResponse("IN_PLAY", 0, 0, true)));
    renderLive();
    expect(screen.queryByText(/chậm cập nhật/)).toBeNull();

    await advance(LIVE_POLL_INTERVAL_MS);

    expect(screen.getByText(/nhà cung cấp đang chậm cập nhật/)).toBeTruthy();
    expect(screen.queryByText(/mất kết nối/)).toBeNull();
  });

  it("shows both clubs' crests and the league logo on each entry", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
    renderLive();

    const entry = screen.getByRole("link").closest("a") as HTMLAnchorElement;
    const images = entry.querySelectorAll("img");
    expect(images).toHaveLength(3);
    expect([...images].map((img) => img.getAttribute("src"))).toEqual([
      "https://crests.football-data.org/2.png",
      "https://crests.football-data.org/3.png",
      "https://crests.football-data.org/PL.png",
    ]);
    expect(entry.getAttribute("href")).toBe("/lich-tran/premier-league/tran-dau/1");
  });

  it("shows the estimated minute in the row footer on phones and under the score on wider screens", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
    renderLive();

    expect(screen.getByText(/^Đang diễn ra$/).textContent).toBe("Đang diễn ra khoảng 1′");
    expect(screen.getAllByText("khoảng 1′")).toHaveLength(2);
  });

  it("labels a match past its kickoff as awaiting an update instead of not started", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
    // The fixture kicked off 30 seconds before the server clock: the provider has not confirmed the start yet.
    render(<LiveMatchList league="PL" round="14" matches={[fixture(1, "TIMED", null, null)]} emblemUrl={null} renderedAt={NOW} />);

    expect(screen.getAllByText("Chờ cập nhật")).toHaveLength(2);
    expect(screen.queryByText("Chưa đá")).toBeNull();
    expect(screen.getByText(/Trận đang diễn ra/)).toBeTruthy();
  });
});

describe("MatchList", () => {
  it("shows an explanatory empty state for a matchweek without fixtures", () => {
    render(<MatchList matches={[]} league="PL" />);

    expect(screen.getByText("Chưa có lịch thi đấu cho vòng này")).toBeTruthy();
    expect(screen.getByText(/chưa công bố trận đấu của vòng đấu này/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("lists every fixture of the matchweek", () => {
    render(
      <MatchList
        league="PL"
        matches={[fixture(1, "FINISHED", 3, 0), fixture(2, "TIMED", null, null)]}
      />,
    );

    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByText("3–0")).toBeTruthy();
    // A fixture that has not started carries its status where the score will appear and again in the footer.
    expect(screen.getAllByText("Chưa đá")).toHaveLength(2);
  });
});
