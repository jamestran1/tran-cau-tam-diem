import { Suspense } from "react";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { HotnessView } from "@/components/hotness/HotnessView";

export const metadata = { title: "Độ nóng" };

/** `/do-nong` — the default league at its current matchweek. */
export default function HotnessDefaultPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <HotnessView league="PL" matchday={null} />
    </Suspense>
  );
}
