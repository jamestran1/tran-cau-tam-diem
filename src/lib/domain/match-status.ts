import type { Match, MatchStatus } from "./types";

type StatusOnly = Pick<Match, "status">;

/** The ball is rolling: first half, half-time break or second half. */
export function isLive(match: StatusOnly): boolean {
  return match.status === "IN_PLAY" || match.status === "PAUSED";
}

/** The result is final and counts towards tables and form. */
export function isFinished(match: StatusOnly): boolean {
  return match.status === "FINISHED" || match.status === "AWARDED";
}

export function hasStarted(match: StatusOnly): boolean {
  return isLive(match) || isFinished(match);
}

/** The match is off its schedule — postponed, suspended or cancelled — so its kickoff time is history. */
export function isOffSchedule(match: StatusOnly): boolean {
  return match.status === "POSTPONED" || match.status === "SUSPENDED" || match.status === "CANCELLED";
}

/**
 * How long after its scheduled kickoff a match may still be waiting for the
 * provider to report it as under way. Longer than any match, stoppage time
 * and the usual late starts.
 */
export const KICKOFF_GRACE_MS = 3 * 60 * 60_000;

type KickoffFact = Pick<Match, "status" | "utcDate">;

/**
 * Kickoff time has come and gone, yet the provider has not reported the match
 * as started. The provider flips a status a little after the whistle, and for
 * a while one of its cache nodes keeps answering with the pre-match schedule,
 * so right after a kickoff the clock is the more reliable witness.
 */
export function isPastKickoff(match: KickoffFact, nowMs: number): boolean {
  if (hasStarted(match) || isOffSchedule(match)) {
    return false;
  }
  const kickoffMs = Date.parse(match.utcDate);
  return kickoffMs <= nowMs && nowMs - kickoffMs < KICKOFF_GRACE_MS;
}

/**
 * The status as a reader should see it. A match whose kickoff time has passed
 * without the provider confirming it is awaiting an update, not "not started".
 */
export function statusLabelVi(match: KickoffFact, nowMs: number): string {
  return isPastKickoff(match, nowMs) ? "Chờ cập nhật" : STATUS_LABELS_VI[match.status];
}

/** True when the result is final and the provider supplied both scores. */
export function isSettled(match: Pick<Match, "status" | "score">): boolean {
  return isFinished(match) && typeof match.score.home === "number" && typeof match.score.away === "number";
}

export const STATUS_LABELS_VI: Record<MatchStatus, string> = {
  SCHEDULED: "Chưa có giờ đá",
  TIMED: "Chưa đá",
  IN_PLAY: "Đang diễn ra",
  PAUSED: "Nghỉ giải lao",
  FINISHED: "Hết trận",
  POSTPONED: "Bị hoãn",
  SUSPENDED: "Tạm dừng",
  CANCELLED: "Bị hủy",
  AWARDED: "Trắng lợi ích",
  TBD: "Chưa xác định",
  WINNER: "Đã có đội thắng",
  UNKNOWN: "Không rõ",
};
