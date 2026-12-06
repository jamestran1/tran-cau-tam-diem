import { Suspense } from "react";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { NewsFeedView } from "@/components/news/NewsFeedView";

export const metadata = { title: "Tin tức" };

/** `/tin-tuc` — the default league. */
export default function NewsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} label="Đang tải tin tức" />}>
      <NewsFeedView league="PL" />
    </Suspense>
  );
}
