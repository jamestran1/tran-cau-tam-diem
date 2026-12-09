import Link from "next/link";
import { ArticleLink, ArticleMeta, NewsBadge } from "@/components/news/Article";
import { paths } from "@/lib/domain/routes";
import type { LeagueCode } from "@/lib/domain/types";
import type { LoadedArticle } from "@/lib/server/news/article-loader";

/**
 * The in-app Vietnamese reader: the full article when it could be fetched and
 * translated, and an honest explanation plus the way out when it could not.
 *
 * Every state names the publisher, links out to the original page safely, and
 * says when the text below is a machine translation.
 */

function Notice({ title, detail }: { title: string; detail: string }) {
  return (
    <div role="note" className="flex flex-col gap-1 rounded-xl border border-border bg-mild-soft p-4 text-sm">
      <p className="font-semibold">{title}</p>
      <p className="text-muted">{detail}</p>
    </div>
  );
}

export function ArticleReaderView({ article, league, now }: { article: LoadedArticle; league: LeagueCode; now: number }) {
  const { item, status, title, summary, blocks, translated, truncated } = article;
  const originalLabel = `Đọc bài gốc tại ${item.source.name}`;

  return (
    <div className="flex flex-col gap-4">
      <nav>
        <Link href={paths.news(league)} className="text-sm text-accent hover:underline">
          ← Tin tức
        </Link>
      </nav>

      <article className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-card sm:p-6">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <NewsBadge category={item.category} />
            <ArticleMeta item={item} now={now} />
          </div>
          <h1 className="text-xl font-bold leading-snug sm:text-2xl">{title}</h1>
          {translated && item.originalTitle !== title && (
            <p className="text-sm text-muted">Tiêu đề gốc: {item.originalTitle}</p>
          )}
          {translated && (
            <p className="text-xs text-muted">Đã dịch tự động sang tiếng Việt — bản dịch có thể chưa hoàn toàn chính xác.</p>
          )}
        </header>

        {status === "ok" ? (
          <>
            {summary && <p className="border-l-2 border-border pl-3 text-sm italic leading-relaxed text-muted">{summary}</p>}
            <div className="flex flex-col gap-4 text-[15px] leading-relaxed">
              {blocks.map((block, index) =>
                block.type === "h2" ? (
                  <h2 key={index} className="pt-2 text-lg font-bold sm:text-xl">
                    {block.text}
                  </h2>
                ) : block.type === "blockquote" ? (
                  <blockquote key={index} className="border-l-2 border-accent/50 pl-3 italic">
                    {block.text}
                  </blockquote>
                ) : (
                  <p key={index}>{block.text}</p>
                ),
              )}
            </div>
            {truncated && (
              <p className="text-xs text-muted">Bài viết dài hơn phần hiển thị — đọc tiếp tại trang gốc.</p>
            )}
          </>
        ) : (
          <>
            <Notice
              title={status === "extraction_failed" ? "Chưa đọc được nội dung bài gốc" : "Bản dịch tự động chưa khả dụng"}
              detail={
                status === "extraction_failed"
                  ? "Trang gốc chặn tự động đọc, yêu cầu đăng ký thành viên, hoặc đang lỗi mạng. Bạn vẫn đọc bài ở trang của nhà báo."
                  : "Dịch vụ dịch tự động đang không khả dụng. Toàn bộ bài gốc vẫn còn nguyên trên trang của nhà báo."
              }
            />
            {summary && <p className="text-sm leading-relaxed text-muted">{summary}</p>}
          </>
        )}

        <footer className="flex flex-col gap-3 border-t border-border pt-4">
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-accent/40 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent-strong transition-colors hover:bg-accent/25"
          >
            {originalLabel}
            <span aria-hidden="true">↗</span>
            <span className="sr-only">(mở ở tab mới)</span>
          </a>
          <p className="text-xs text-muted">
            Bài viết thuộc về <span className="font-medium">{item.source.name}</span>.{" "}
            <ArticleLink href={item.link} className="text-accent hover:underline">
              Xem bản gốc
            </ArticleLink>
            .
          </p>
        </footer>
      </article>
    </div>
  );
}
