import { describe, expect, it } from "vitest";
import { KICKOFF_GRACE_MS, isPastKickoff, statusLabelVi } from "./match-status";

/** Sunday 6 December 2026: the north London derby kicks off at 16:30 UTC (23:30 in Vietnam). */
const KICKOFF = Date.parse("2026-12-06T16:30:00Z");
const NOW = KICKOFF + 6 * 60_000;

const timed = { status: "TIMED", utcDate: "2026-12-06T16:30:00Z" } as const;

describe("isPastKickoff", () => {
  it("is true once the kickoff time has passed and the provider has not reported a start", () => {
    expect(isPastKickoff(timed, KICKOFF - 1)).toBe(false);
    expect(isPastKickoff(timed, NOW)).toBe(true);
    expect(isPastKickoff({ status: "SCHEDULED", utcDate: timed.utcDate }, NOW)).toBe(true);
  });

  it("is false once the provider reports the match as started or finished", () => {
    for (const status of ["IN_PLAY", "PAUSED", "FINISHED", "AWARDED"] as const) {
      expect(isPastKickoff({ status, utcDate: timed.utcDate }, NOW)).toBe(false);
    }
  });

  it("ignores matches that are off their schedule", () => {
    // A postponed match keeps its original kickoff time until it is rescheduled; it is not waiting on anyone.
    for (const status of ["POSTPONED", "SUSPENDED", "CANCELLED"] as const) {
      expect(isPastKickoff({ status, utcDate: timed.utcDate }, NOW)).toBe(false);
    }
  });

  it("gives up after the grace period, so a record the provider never updates cannot look live forever", () => {
    expect(isPastKickoff(timed, KICKOFF + KICKOFF_GRACE_MS - 1)).toBe(true);
    expect(isPastKickoff(timed, KICKOFF + KICKOFF_GRACE_MS)).toBe(false);
    // Longer than any match, with stoppage time and a late start to spare.
    expect(KICKOFF_GRACE_MS).toBe(3 * 60 * 60_000);
  });

  it("is false without a usable kickoff time", () => {
    expect(isPastKickoff({ status: "TIMED", utcDate: "not a date" }, NOW)).toBe(false);
  });
});

describe("statusLabelVi", () => {
  it("says a match past its kickoff is awaiting an update rather than not started", () => {
    expect(statusLabelVi(timed, KICKOFF - 60_000)).toBe("Chưa đá");
    expect(statusLabelVi(timed, NOW)).toBe("Chờ cập nhật");
    expect(statusLabelVi({ status: "FINISHED", utcDate: timed.utcDate }, NOW)).toBe("Hết trận");
  });
});
