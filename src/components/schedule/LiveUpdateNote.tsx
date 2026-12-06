import { formatClockVi } from "@/lib/domain/time";

interface LiveUpdateNoteProps {
  /** The view is refreshing itself: a match is in play or has just kicked off. */
  polling: boolean;
  /** `fetchedAt` of the latest successful poll. */
  lastUpdated: string | null;
  /** The latest poll failed. */
  failed: boolean;
  /** The latest poll was answered from the server's cache because the provider is behind. */
  stale: boolean;
}

/** Says that scores refresh themselves while a match is in play, and says when something is in the way of that. */
export function LiveUpdateNote({ polling, lastUpdated, failed, stale }: LiveUpdateNoteProps) {
  if (!polling) {
    return null;
  }
  return (
    <p role="status" className="text-xs text-muted">
      <span className="font-medium text-live">Trận đang diễn ra</span> — tỷ số tự cập nhật mỗi 30 giây
      {lastUpdated && (
        <>
          {" "}
          (cập nhật lần cuối lúc <time dateTime={lastUpdated}>{formatClockVi(lastUpdated)}</time>)
        </>
      )}
      {failed
        ? " — mất kết nối, đang hiển thị kết quả gần nhất"
        : stale
          ? " — nhà cung cấp đang chậm cập nhật, hiển thị kết quả gần nhất"
          : null}
    </p>
  );
}
