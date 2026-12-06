import { Suspense } from "react";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ScheduleView } from "@/components/schedule/ScheduleView";

export const metadata = { title: "Lịch trận" };

/** `/lich-tran` — the default league at its current matchweek. */
export default function ScheduleDefaultPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <ScheduleView league="PL" matchday={null} />
    </Suspense>
  );
}
