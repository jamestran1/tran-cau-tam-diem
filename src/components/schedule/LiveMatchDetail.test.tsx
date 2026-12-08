import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Match, MatchStatus } from "@/lib/domain/types";
import { LIVE_POLL_INTERVAL_MS } from "@/lib/client/use-live-matches";
import { LiveMatchDetail } from "./LiveMatchDetail";

/** Sunday 6 December 2026, 00:45 in Vietnam: the north London derby kicked off at 23:30. */
const NOW = Date.parse("2026-12-06T16:45:30Z");

const club = (id: number, shortName: string) => ({
  id,
  name: `${shortName} FC`,
  shortName,
  tla: shortName.slice(0, 3).toUpperCase(),
  crestUrl: `https://crests.football-data.org/${id}.png`,
});

function match(status: MatchStatus, score: { home: number | null; away: number | null }): Match {
  return {
    id: 560672,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate: "2026-12-06T16:30:00Z",
    status,
    lastUpdated: null,
    home: club(73, "Tottenham"),
    away: club(57, "Arsenal"),
    score,
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

function liveResponse(status: MatchStatus, home: number, away: number): Response {
  return new Response(
    JSON.stringify({ matches: [{ id: 560672, status, score: { home, away }, winner: null }], fetchedAt: "2026-12-06T16:46:00.000Z", stale: false }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderDetail(match_: Match) {
  return render(
    <LiveMatchDetail
      match={match_}
      league="PL"
      emblemUrl={null}
      venue="Tottenham Hotspur Stadium"
      fetchedAt="2026-12-06T16:45:00.000Z"
      stale={false}
      renderedAt={NOW}
    />,
  );
}

const scoreLabelled = (label: string) => document.querySelector(`p[aria-label="${label}"]`);
const fact = (label: string) => [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)?.nextElementSibling?.textContent;

describe("LiveMatchDetail", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the result, status, kickoff, venue, matchweek and a link to each club's season", () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    renderDetail(match("FINISHED", { home: 2, away: 1 }));

    expect(scoreLabelled("Tỷ số 2–1")).toBeTruthy();
    expect(fact("Tình trạng")).toBe("Hết trận");
    expect(fact("Giờ đá (giờ VN)")).toBe("23:30 · Chủ nhật, 06/12");
    expect(fact("Sân vận động")).toBe("Tottenham Hotspur Stadium");
    expect(screen.getByText(/Vòng 14/)).toBeTruthy();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/lich-tran/premier-league/14",
      "/doi-bong/premier-league/73",
      "/doi-bong/premier-league/57",
    ]);
    // Nothing is in play or about to kick off, so the browser stays quiet.
    expect(screen.queryByText(/Trận đang diễn ra/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("updates the score of a match in play without a reload", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(liveResponse("IN_PLAY", 2, 0));
    vi.stubGlobal("fetch", fetchMock);
    renderDetail(match("IN_PLAY", { home: 1, away: 0 }));

    expect(scoreLabelled("Tỷ số tạm thời 1–0")).toBeTruthy();
    expect(screen.getByText(/Trận đang diễn ra/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/matches/live?league=PL&matchday=14");
    expect(scoreLabelled("Tỷ số tạm thời 2–0")).toBeTruthy();
    expect(scoreLabelled("Tỷ số tạm thời 1–0")).toBeNull();
  });

  it("shows the final score after the final whistle and stops polling", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(liveResponse("FINISHED", 2, 1));
    vi.stubGlobal("fetch", fetchMock);
    renderDetail(match("IN_PLAY", { home: 1, away: 0 }));

    await advance(LIVE_POLL_INTERVAL_MS);

    expect(scoreLabelled("Tỷ số 2–1")).toBeTruthy();
    expect(fact("Tình trạng")).toBe("Hết trận");
    expect(screen.queryByText(/Trận đang diễn ra/)).toBeNull();

    await advance(5 * LIVE_POLL_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
