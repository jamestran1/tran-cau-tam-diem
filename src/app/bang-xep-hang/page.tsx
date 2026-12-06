import { Suspense } from "react";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { StandingsView } from "@/components/standings/StandingsView";

export const metadata = { title: 'Bảng xếp hạng' };

/** `/bang-xep-hang` — the default league. */
export default function StandingsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <StandingsView league="PL" />
    </Suspense>
  );
}
