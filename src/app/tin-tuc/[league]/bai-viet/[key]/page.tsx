import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ListSkeleton } from "@/components/feedback/DataNotice";
import { ArticleReaderView } from "@/components/news/ArticleReaderView";
import { leagueBySlug } from "@/lib/domain/leagues";
import { nowMs } from "@/lib/server/clock";
import { loadArticle } from "@/lib/server/news/article-loader";

/** `/tin-tuc/{league}/bai-viet/{key}` — the in-app Vietnamese reader. */
export default function ArticlePage({ params }: PageProps<'/tin-tuc/[league]/bai-viet/[key]'>) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} label="Đang tải bài viết" />}>
      <Resolved params={params} />
    </Suspense>
  );
}

async function Resolved({ params }: { params: PageProps<'/tin-tuc/[league]/bai-viet/[key]'>["params"] }) {
  await connection();
  const { league: leagueSlug, key } = await params;
  const league = leagueBySlug(leagueSlug);
  if (!league) {
    notFound();
  }
  // The key resolves against the app's own feeds; an unknown key is a 404,
  // and no request leaves the server for anything it did not publish.
  const article = await loadArticle(league.code, key);
  if (article === null) {
    notFound();
  }
  return <ArticleReaderView article={article} league={league.code} now={nowMs()} />;
}
