import { Suspense } from "react";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ScorersView } from "@/components/scorers/ScorersView";

export const metadata = { title: 'Vua phá lưới' };

/** `/vua-pha-luong` — the default league. */
export default function ScorersPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <ScorersView league="PL" board="goals" />
    </Suspense>
  );
}
