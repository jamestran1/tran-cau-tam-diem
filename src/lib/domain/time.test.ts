import { describe, expect, it } from "vitest";
import { formatClockVi, formatDateVi, formatDateTimeVi, formatKickoff } from "./time";

describe("formatKickoff", () => {
  it("shows a 20:45 UK kickoff as 03:45 the next day in Vietnam", () => {
    // 20:45 GMT in England on Saturday 5 December.
    expect(formatKickoff("2026-12-05T20:45:00Z", "PL")).toEqual({
      time: "03:45",
      date: "Chủ nhật, 06/12",
      dateKey: "2026-12-06",
      nextDay: true,
      local: "20:45 ngày 05/12 (giờ Anh)",
    });
  });

  it("keeps the venue's own clock, daylight saving included, for the original local time", () => {
    // 19:45 BST in England is 18:45 UTC, which is 01:45 on Sunday 23/08 in Vietnam.
    expect(formatKickoff("2026-08-22T18:45:00Z", "PL")).toMatchObject({
      time: "01:45",
      date: "Chủ nhật, 23/08",
      nextDay: true,
      local: "19:45 ngày 22/08 (giờ Anh)",
    });
  });

  it("omits the original local time when both places share the date", () => {
    // 14:00 GMT is 21:00 the same evening in Vietnam.
    expect(formatKickoff("2026-12-06T14:00:00Z", "PL")).toEqual({
      time: "21:00",
      date: "Chủ nhật, 06/12",
      dateKey: "2026-12-06",
      nextDay: false,
      local: null,
    });
  });

  it("reads Serie A kickoffs in Italian time", () => {
    // 20:45 CET in Italy is 19:45 UTC, which is 02:45 on Monday 07/12 in Vietnam.
    expect(formatKickoff("2026-12-06T19:45:00Z", "SA")).toMatchObject({
      time: "02:45",
      date: "Thứ 2, 07/12",
      nextDay: true,
      local: "20:45 ngày 06/12 (giờ Ý)",
    });
  });

  it("returns null for a missing or invalid instant", () => {
    expect(formatKickoff(null, "PL")).toBeNull();
    expect(formatKickoff("not a date", "PL")).toBeNull();
  });
});

describe("Vietnam time formatters", () => {
  it("format a timestamp as clock, date and date-time in Vietnam time", () => {
    expect(formatClockVi("2026-12-06T15:31:07.570Z")).toBe("22:31");
    expect(formatDateVi("2026-12-06T15:31:07.570Z")).toBe("Chủ nhật, 06/12");
    expect(formatDateTimeVi("2026-12-06T15:31:07.570Z")).toBe("22:31 06/12/2026");
  });

  it("accept epoch milliseconds and Date objects", () => {
    const ms = Date.parse("2026-12-06T17:00:00Z");
    // 17:00 UTC is midnight on Monday 07/12 in Vietnam; a day later is Tuesday 08/12.
    expect(formatClockVi(ms)).toBe("00:00");
    expect(formatDateVi(new Date(ms + 24 * 3600_000))).toBe("Thứ 3, 08/12");
  });

  it("return an empty string for a missing instant", () => {
    expect(formatClockVi(null)).toBe("");
    expect(formatDateVi("")).toBe("");
    expect(formatDateTimeVi(undefined)).toBe("");
  });
});
