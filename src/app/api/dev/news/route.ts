import { NextResponse, type NextRequest } from "next/server";
import { NEWS_FRESHNESS_MS, NEWS_FEED_LIMIT, buildNewsFeed, isFreshNews, relativeTimeVi } from "@/lib/domain/news";
import { isLeagueCode } from "@/lib/domain/leagues";
import { paths } from "@/lib/domain/routes";
import { nowMs } from "@/lib/server/clock";
import { NEWS_TTL_MS, getNews } from "@/lib/server/news";

/**
 * `GET /api/dev/news?league=PL`
 *
 * Development only; 404 anywhere else. Shows what the news layer makes of the
 * live feeds right now: how each source fared, and the articles with the
 * headline, source, time and link a page would show.
 */
export async function GET(request: NextRequest) {
  // Reading the request is what keeps this handler out of the production build's prerender.
  const leagueParam = request.nextUrl.searchParams.get("league") ?? "PL";
  if (process.env.NODE_ENV !== "development") {
    return new NextResponse(null, { status: 404 });
  }
  if (!isLeagueCode(leagueParam)) {
    return NextResponse.json({ error: "invalid_params" } as const, { status: 400 });
  }

  const now = nowMs();
  let news: Awaited<ReturnType<typeof getNews>>;
  try {
    news = await getNews(leagueParam);
  } catch (error) {
    return NextResponse.json(
      { error: "news_unavailable", message: error instanceof Error ? error.message : String(error) } as const,
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const feed = buildNewsFeed(news.data.items, now);
  return NextResponse.json(
    {
      league: leagueParam,
      generatedAt: new Date(now).toISOString(),
      freshnessWindowMs: NEWS_FRESHNESS_MS,
      feedLimit: NEWS_FEED_LIMIT,
      cache: { ttlMs: NEWS_TTL_MS, stale: news.stale, fetchedAt: news.fetchedAt },
      sources: news.data.sources,
      itemCount: news.data.items.length,
      feed: feed.map((item) => ({
        ...item,
        fresh: isFreshNews(item, now),
        age: relativeTimeVi(item.publishedAt, now),
        readerUrl: paths.article(leagueParam, item.articleKey),
      })),
      labelled: news.data.items
        .filter((item) => item.category !== "news")
        .map((item) => ({ category: item.category, source: item.source.id, title: item.title })),
    } as const,
    { headers: { "Cache-Control": "no-store" } },
  );
}
