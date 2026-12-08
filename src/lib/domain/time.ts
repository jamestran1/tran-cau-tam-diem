/**
 * Time formatting for the UI.
 *
 * Kickoff times are shown in Vietnam time (Asia/Ho_Chi_Minh). Vietnam has no
 * daylight saving time, so a fixed UTC+7 offset is exact all year and needs no
 * timezone database — deterministic output, on any host.
 */
import type { LeagueCode } from "./types";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Indexed by `Date#getUTCDay()` (0 = Sunday). */
const WEEKDAYS_VI = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"] as const;

/**
 * Where the league is played; used to show the original local date when it
 * differs from Vietnam's. The Champions League is played across a continent;
 * Central European time covers every kickoff slot it uses.
 */
export const LEAGUE_TIME_ZONES: Record<LeagueCode, string> = {
  PL: "Europe/London",
  SA: "Europe/Rome",
  CL: "Europe/Berlin",
};

export const LEAGUE_TIME_ZONE_LABELS_VI: Record<LeagueCode, string> = {
  PL: "giờ Anh",
  SA: "giờ Ý",
  CL: "giờ châu Âu",
};

export interface CivilTime {
  year: number;
  /** 1–12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
}

export interface KickoffDisplay {
  /** Vietnam time, e.g. `03:45`. */
  time: string;
  /** Vietnam date with weekday, e.g. `Chủ nhật, 06/12`. */
  date: string;
  /** Vietnam date as `YYYY-MM-DD`, for grouping matches into days. */
  dateKey: string;
  /** True when the kickoff falls on a later date in Vietnam than at the venue. */
  nextDay: boolean;
  /** Original local date and time at the venue, e.g. `20:45 ngày 05/12`, shown only when `nextDay`. */
  local: string | null;
}

/** Parses an instant (`Date`, epoch milliseconds or ISO string); null when it is missing or invalid. */
export function toInstantMs(instant: string | number | Date | null | undefined): number | null {
  let ms: number;
  if (instant instanceof Date) {
    ms = instant.getTime();
  } else if (typeof instant === "number") {
    ms = instant;
  } else if (typeof instant === "string" && instant.length > 0) {
    ms = Date.parse(instant);
  } else {
    return null;
  }
  return Number.isFinite(ms) ? ms : null;
}

/** Civil time in Vietnam, by plain UTC arithmetic: no host timezone involved. */
export function vietnamTime(ms: number): CivilTime {
  const shifted = new Date(ms + VIETNAM_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Civil time in an IANA zone. `Intl` is what knows about Europe/London's daylight saving. */
export function zonedTime(ms: number, timeZone: string): CivilTime | null {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    formatters.set(timeZone, formatter);
  }

  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;
  let hour = 0;
  let minute = 0;
  let weekday = 0;
  for (const part of formatter.formatToParts(new Date(ms))) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value);
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "weekday":
        weekday = WEEKDAY_INDEX[part.value] ?? 0;
        break;
      default:
        break;
    }
  }
  if (year === undefined || month === undefined || day === undefined) {
    return null;
  }
  return { year, month, day, hour, minute, weekday };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function dateKey(time: CivilTime): string {
  return `${time.year}-${pad(time.month)}-${pad(time.day)}`;
}

export function clock(time: CivilTime): string {
  return `${pad(time.hour)}:${pad(time.minute)}`;
}

/** `06/12`, the Vietnamese day/month order. */
export function dayMonth(time: CivilTime): string {
  return `${pad(time.day)}/${pad(time.month)}`;
}

/** e.g. `Chủ nhật, 06/12`. */
export function weekdayDate(time: CivilTime): string {
  return `${WEEKDAYS_VI[time.weekday]}, ${dayMonth(time)}`;
}

/** Vietnam clock time, e.g. `03:45`; an empty string for a missing instant. */
export function formatClockVi(instant: string | number | Date | null | undefined): string {
  const ms = toInstantMs(instant);
  return ms === null ? "" : clock(vietnamTime(ms));
}

/** Vietnam date with weekday, e.g. `Chủ nhật, 06/12`; an empty string for a missing instant. */
export function formatDateVi(instant: string | number | Date | null | undefined): string {
  const ms = toInstantMs(instant);
  return ms === null ? "" : weekdayDate(vietnamTime(ms));
}

/** Vietnam date and time, e.g. `21:05 06/12/2026`; an empty string for a missing instant. */
export function formatDateTimeVi(instant: string | number | Date | null | undefined): string {
  const ms = toInstantMs(instant);
  if (ms === null) {
    return "";
  }
  const time = vietnamTime(ms);
  return `${clock(time)} ${dayMonth(time)}/${time.year}`;
}

/** Venue-local clock time and date, e.g. `16:30 06/12`; null for a missing instant or unknown zone. */
export function formatLocalDateTime(utcDate: string | number | Date | null | undefined, league: LeagueCode): string | null {
  const ms = toInstantMs(utcDate);
  if (ms === null) {
    return null;
  }
  const local = zonedTime(ms, LEAGUE_TIME_ZONES[league]);
  return local ? `${clock(local)} ${dayMonth(local)}` : null;
}

/** How a kickoff is presented: Vietnam time first, plus the venue's local time when the day differs. */
export function formatKickoff(utcDate: string | number | Date | null | undefined, league: LeagueCode): KickoffDisplay | null {
  const ms = toInstantMs(utcDate);
  if (ms === null) {
    return null;
  }
  const vietnam = vietnamTime(ms);
  const local = zonedTime(ms, LEAGUE_TIME_ZONES[league]);
  const nextDay = local !== null && dateKey(local) !== dateKey(vietnam);
  return {
    time: clock(vietnam),
    date: weekdayDate(vietnam),
    dateKey: dateKey(vietnam),
    nextDay,
    local: nextDay && local ? `${clock(local)} ngày ${dayMonth(local)} (${LEAGUE_TIME_ZONE_LABELS_VI[league]})` : null,
  };
}
