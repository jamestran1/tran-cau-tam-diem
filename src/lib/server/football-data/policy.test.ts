import { describe, expect, it } from "vitest";
import { KICKOFF_GRACE_MS } from "@/lib/domain/match-status";
import type { Match } from "@/lib/domain/types";
import { fixturesTtlMs, TTL_MS } from "./policy";

const KICKOFF_MS = Date.parse("2026-12-06T16:30:00Z");

function fixture(overrides: Partial<Pick<Match, "status" | "utcDate">> = {}): Pick<Match, "status" | "utcDate"> {
  return { status: "TIMED", utcDate: "2026-12-06T16:30:00Z", ...overrides };
}

describe("fixturesTtlMs", () => {
  it("keeps fixtures for 45 seconds while any match is in play", () => {
    expect(fixturesTtlMs([fixture(), fixture({ status: "IN_PLAY" })], 0)).toBe(TTL_MS.liveFixtures);
    expect(fixturesTtlMs([fixture({ status: "PAUSED" })], 0)).toBe(TTL_MS.liveFixtures);
    expect(TTL_MS.liveFixtures).toBe(45_000);
  });

  it("keeps fixtures for 5 minutes when nothing is upcoming", () => {
    const allSettled = [fixture({ status: "FINISHED" }), fixture({ status: "POSTPONED" })];

    expect(fixturesTtlMs(allSettled, KICKOFF_MS + 60_000)).toBe(TTL_MS.fixtures);
    expect(fixturesTtlMs([], KICKOFF_MS)).toBe(TTL_MS.fixtures);
    expect(TTL_MS.fixtures).toBe(300_000);
  });

  it("expires at the next kickoff so a match never starts against a cached 'not started'", () => {
    expect(fixturesTtlMs([fixture()], KICKOFF_MS - 120_000)).toBe(120_000);
  });

  it("never lets the upcoming kickoff shorten the lifetime below a few seconds", () => {
    expect(fixturesTtlMs([fixture()], KICKOFF_MS - 500)).toBe(5_000);
  });

  it("caps the lifetime at 5 minutes when the next kickoff is further away", () => {
    expect(fixturesTtlMs([fixture()], KICKOFF_MS - 3 * 3600_000)).toBe(TTL_MS.fixtures);
  });

  it("ignores a kickoff that is long past, e.g. a record the provider never updated", () => {
    const stale = [fixture({ utcDate: "2026-12-06T12:00:00Z" })];

    expect(fixturesTtlMs(stale, KICKOFF_MS)).toBe(TTL_MS.fixtures);
  });

  it("treats a match past its kickoff but not yet reported as started as in play", () => {
    // The provider's stale pre-match copy, fetched three minutes after the whistle.
    expect(fixturesTtlMs([fixture()], KICKOFF_MS + 3 * 60_000)).toBe(TTL_MS.liveFixtures);
    // With a match not started ahead of it in the same list, the past kickoff still wins.
    const mixed = [fixture({ utcDate: "2026-12-06T15:00:00Z" }), fixture({ utcDate: "2026-12-08T20:00:00Z" })];
    expect(fixturesTtlMs(mixed, KICKOFF_MS)).toBe(TTL_MS.liveFixtures);
  });

  it("goes back to the normal lifetime once such a match is long overdue", () => {
    expect(fixturesTtlMs([fixture()], KICKOFF_MS + KICKOFF_GRACE_MS)).toBe(TTL_MS.fixtures);
  });

  it("uses the earliest of several upcoming kickoffs", () => {
    const upcoming = [fixture({ utcDate: "2026-12-06T16:36:00Z" }), fixture({ utcDate: "2026-12-06T16:34:00Z" })];

    expect(fixturesTtlMs(upcoming, KICKOFF_MS)).toBe(4 * 60_000);
  });
});
