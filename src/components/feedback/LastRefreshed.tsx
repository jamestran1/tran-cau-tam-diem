import type { ReactNode } from "react";
import { formatDateTimeVi } from "@/lib/domain/time";

/** When the figures shown were last fetched, so nobody takes an old number for a live one. */
export function LastRefreshed({ fetchedAt }: { fetchedAt: string }) {
  return (
    <p className="text-xs text-muted">
      Cập nhật lần cuối: <time dateTime={fetchedAt}>{formatDateTimeVi(fetchedAt)}</time>
    </p>
  );
}

/** A heading with the league emblem and, underneath it, when its data was last refreshed. */
export function SectionHeader({
  title,
  emblem,
  fetchedAt,
}: {
  title: string;
  emblem: ReactNode;
  /** Null while nothing has been fetched, e.g. when every source failed. */
  fetchedAt: string | null;
}) {
  return (
    <header className="flex items-center gap-3">
      <div className="shrink-0">{emblem}</div>
      <div className="min-w-0">
        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
        {fetchedAt && <LastRefreshed fetchedAt={fetchedAt} />}
      </div>
    </header>
  );
}
