import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Match, MatchStatus } from "@/lib/domain/types";
import {
  KICKOFF_WATCH_WINDOW_MS,
  LIVE_POLL_INTERVAL_MS,
  useLiveMatches,
  useTickingClock,
} from "./use-live-matches";

/** Saturday 6 December 2026, 21:00 Vietnam time: the match below has just kicked off. */
const NOW = Date.parse("2026-12-06T14:00:30Z");
const KICKOFF = "2026-12-06T14:00:00Z";

const club = (id: number) => ({ id, name: `Club ${id}`, shortName: `Club ${id}`, tla: `C${id}`, crestUrl: null });

function fixture(id: number, status: MatchStatus, score: { home: number | null; away: number | null } = { home: null, away: null }, utcDate = KICKOFF): Match {
  return {
    id,
    league: "PL",
    seasonStartYear: 2026,
    matchday: 14,
    stage: "LEAGUE_STAGE",
    utcDate,
    status,
    lastUpdated: null,
    home: club(id * 2),
    away: club(id * 2 + 1),
    score,
    halfTimeScore: { home: null, away: null },
    winner: null,
  };
}

function liveResponse(status: MatchStatus, home: number | null, away: number | null, stale = false): Response {
  return new Response(
    JSON.stringify({
      matches: [{ id: 1, status, score: { home, away }, winner: null }],
      fetchedAt: "2026-12-06T14:01:00.000Z",
      stale,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function stubFetch(...responses: Response[]) {
  return vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) {
      throw new Error("stubFetch ran out of responses");
    }
    return next;
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("useLiveMatches", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not fetch on mount and keeps the server-rendered fixtures", async () => {
    const fetchImpl = stubFetch();
    const initialMatches = [fixture(1, "IN_PLAY", { home: 0, away: 0 })];
    const { result } = renderHook(() => useLiveMatches({ league: "PL", round: "14", initialMatches, fetchImpl }));

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.current.matches[0].score).toEqual({ home: 0, away: 0 });
    expect(result.current.polling).toBe(true);
  });

  it("updates the score every 30 seconds while a match is in play", async () => {
    const fetchImpl = stubFetch(
      liveResponse("IN_PLAY", 1, 0),
      liveResponse("IN_PLAY", 1, 1),
      liveResponse("IN_PLAY", 2, 1),
    );
    const { result } = renderHook(() =>
      useLiveMatches({ league: "PL", round: "14", initialMatches: [fixture(1, "IN_PLAY", { home: 0, away: 0 })], fetchImpl }),
    );

    await advance(LIVE_POLL_INTERVAL_MS - 1);
    expect(fetchImpl).not.toHaveBeenCalled();

    await advance(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toBe("/api/matches/live?league=PL&matchday=14");
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
    expect(result.current.lastUpdated).toBe("2026-12-06T14:01:00.000Z");

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 1 });
    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.matches[0].score).toEqual({ home: 2, away: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("stops polling once the final whistle blows", async () => {
    const fetchImpl = stubFetch(liveResponse("FINISHED", 2, 1));
    const { result } = renderHook(() =>
      useLiveMatches({ league: "PL", round: "14", initialMatches: [fixture(1, "IN_PLAY", { home: 0, away: 0 })], fetchImpl }),
    );

    await advance(LIVE_POLL_INTERVAL_MS);

    expect(result.current.matches[0]).toMatchObject({ status: "FINISHED", score: { home: 2, away: 1 } });
    expect(result.current.polling).toBe(false);

    await advance(10 * LIVE_POLL_INTERVAL_MS);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("never polls when nothing is in play or about to kick off", async () => {
    const fetchImpl = stubFetch();
    renderHook(() =>
      useLiveMatches({
        league: "SA",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, "2026-12-06T20:00:00Z")],
        fetchImpl,
      }),
    );

    await advance(5 * LIVE_POLL_INTERVAL_MS);

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("checks once when a match kicks off, then keeps polling if it is live", async () => {
    const tenMinutes = 10 * 60_000;
    const fetchImpl = stubFetch(liveResponse("IN_PLAY", 0, 0));
    const { result } = renderHook(() =>
      useLiveMatches({
        league: "PL",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, new Date(NOW + tenMinutes).toISOString())],
        fetchImpl,
      }),
    );

    expect(result.current.polling).toBe(false);
    await advance(tenMinutes);
    expect(fetchImpl).not.toHaveBeenCalled();

    await advance(2_000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.current.polling).toBe(true);

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps checking when a match is past its kickoff but the provider has not confirmed the start", async () => {
    // The page was rendered three minutes after the whistle, from the provider's stale pre-match copy.
    const fetchImpl = stubFetch(liveResponse("TIMED", null, null), liveResponse("IN_PLAY", 0, 0));
    const { result } = renderHook(() =>
      useLiveMatches({
        league: "PL",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, "2026-12-06T13:57:00Z")],
        fetchImpl,
      }),
    );

    expect(result.current.polling).toBe(true);

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.matches[0].status).toBe("TIMED");
    expect(result.current.polling).toBe(true);

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.matches[0]).toMatchObject({ status: "IN_PLAY", score: { home: 0, away: 0 } });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps checking when the kickoff check itself is answered with 'not started'", async () => {
    const fetchImpl = stubFetch(liveResponse("TIMED", null, null), liveResponse("IN_PLAY", 1, 0));
    const tenMinutes = 10 * 60_000;
    const { result } = renderHook(() =>
      useLiveMatches({
        league: "PL",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, new Date(NOW + tenMinutes).toISOString())],
        fetchImpl,
      }),
    );

    await advance(tenMinutes + 2_000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.current.polling).toBe(true);

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
  });

  it("stops checking once such a match is hours overdue", async () => {
    const fetchImpl = stubFetch();
    const { result } = renderHook(() =>
      useLiveMatches({
        league: "PL",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, "2026-12-06T10:00:00Z")],
        fetchImpl,
      }),
    );

    expect(result.current.polling).toBe(false);

    await advance(5 * LIVE_POLL_INTERVAL_MS);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("ignores kickoffs that are further away than the watch window", async () => {
    const later = KICKOFF_WATCH_WINDOW_MS + 60_000;
    const fetchImpl = stubFetch();
    renderHook(() =>
      useLiveMatches({
        league: "PL",
        round: "14",
        initialMatches: [fixture(1, "TIMED", undefined, new Date(NOW + later).toISOString())],
        fetchImpl,
      }),
    );

    await advance(KICKOFF_WATCH_WINDOW_MS);

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("keeps showing the last known scores when a poll fails", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => liveResponse("IN_PLAY", 1, 0))
      .mockImplementationOnce(async () => new Response("down", { status: 503 }));
    const { result } = renderHook(() =>
      useLiveMatches({ league: "PL", round: "14", initialMatches: [fixture(1, "IN_PLAY", { home: 0, away: 0 })], fetchImpl }),
    );

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
    expect(result.current.failed).toBe(false);

    await advance(LIVE_POLL_INTERVAL_MS);

    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
    expect(result.current.failed).toBe(true);
    expect(result.current.polling).toBe(true);
  });

  it("reports when the endpoint answers from its cache because the provider is behind", async () => {
    const fetchImpl = stubFetch(liveResponse("IN_PLAY", 1, 0, true), liveResponse("IN_PLAY", 1, 0));
    const { result } = renderHook(() =>
      useLiveMatches({ league: "PL", round: "14", initialMatches: [fixture(1, "IN_PLAY", { home: 0, away: 0 })], fetchImpl }),
    );
    expect(result.current.stale).toBe(false);

    await advance(LIVE_POLL_INTERVAL_MS);
    // The scores are still applied: they are the last known ones.
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
    expect(result.current.stale).toBe(true);
    expect(result.current.failed).toBe(false);

    await advance(LIVE_POLL_INTERVAL_MS);
    expect(result.current.stale).toBe(false);
  });

  it("skips polls while the tab is hidden and catches up when it is shown again", async () => {
    const fetchImpl = stubFetch(liveResponse("IN_PLAY", 1, 0), liveResponse("IN_PLAY", 2, 0));
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("hidden");
    const { result } = renderHook(() =>
      useLiveMatches({ league: "PL", round: "14", initialMatches: [fixture(1, "IN_PLAY", { home: 0, away: 0 })], fetchImpl }),
    );

    await advance(2 * LIVE_POLL_INTERVAL_MS);
    expect(fetchImpl).not.toHaveBeenCalled();

    visibility.mockReturnValue("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(result.current.matches[0].score).toEqual({ home: 1, away: 0 });
    visibility.mockRestore();
  });

  it("ignores updates for matches it does not show", async () => {
    const fetchImpl = stubFetch(
      new Response(JSON.stringify({ matches: [{ id: 999, status: "FINISHED", score: { home: 5, away: 0 }, winner: "HOME" }], fetchedAt: "x", stale: false }), { status: 200 }),
    );
    const initialMatches = [fixture(1, "IN_PLAY", { home: 0, away: 0 })];
    const { result } = renderHook(() => useLiveMatches({ league: "PL", round: "14", initialMatches, fetchImpl }));

    await advance(LIVE_POLL_INTERVAL_MS);

    expect(result.current.matches[0]).toMatchObject({ status: "IN_PLAY", score: { home: 0, away: 0 } });
  });
});

describe("useTickingClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("matches the server clock for the first paint, then follows the browser", async () => {
    const { result, rerender } = renderHook(({ active }: { active: boolean }) => useTickingClock(NOW - 20_000, active), {
      initialProps: { active: true },
    });
    expect(result.current).toBe(NOW - 20_000);

    await advance(1_000);
    expect(result.current).toBe(NOW + 1_000);

    // The interval keeps its own 30-second cadence from mount, so it ticks at NOW + 30s.
    await advance(30_000);
    expect(result.current).toBe(NOW + 30_000);

    vi.setSystemTime(NOW + 120_000);
    rerender({ active: false });
    await advance(60_000);
    expect(result.current).toBe(NOW + 30_000);
  });
});
