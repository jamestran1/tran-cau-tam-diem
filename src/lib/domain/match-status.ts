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
