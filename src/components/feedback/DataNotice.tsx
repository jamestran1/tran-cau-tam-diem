import type { ReactNode } from "react";
import { formatDateTimeVi } from "@/lib/domain/time";
import { RetryButton } from "./RetryButton";

const FAILURE_MESSAGES = {
  config: "Chưa cấu hình khóa truy cập dữ liệu (FOOTBALL_DATA_API_KEY).",
  unavailable: "Không tải được dữ liệu từ nhà cung cấp. Vui lòng thử lại sau ít phút.",
} as const;

/** Placeholder shown while a data block streams in. */
export function ListSkeleton({ rows = 4, label = "Đang tải dữ liệu" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <ul className="flex flex-col gap-2">
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className="h-[4.25rem] animate-pulse rounded-xl border border-border bg-surface" aria-hidden="true" />
        ))}
      </ul>
    </div>
  );
}

/** Shown when the provider answered but the data is older than it should be. */
export function StaleNotice({ fetchedAt }: { fetchedAt: string }) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface-muted p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p>
        <strong className="font-semibold">Dữ liệu có thể chưa được cập nhật.</strong> Lần tải thành công gần nhất:{" "}
        <time dateTime={fetchedAt} className="tnum font-medium">
          {formatDateTimeVi(fetchedAt)}
        </time>
        .
      </p>
      <RetryButton />
    </div>
  );
}

/** Shown when nothing could be loaded and there is no earlier data to fall back on. */
export function LoadError({ reason }: { reason: keyof typeof FAILURE_MESSAGES }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <div>
        <p className="font-semibold">Không thể hiển thị dữ liệu</p>
        <p className="mt-1 text-sm text-muted">{FAILURE_MESSAGES[reason]}</p>
      </div>
      <RetryButton />
    </div>
  );
}

/** Shown when a provider response arrived but contains nothing. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-surface-muted p-6 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}
