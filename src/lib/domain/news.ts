import { clubLeague, foldDiacritics } from "@/lib/clubs/aliases";
import { formatDateTimeVi, toInstantMs, vietnamTime } from "./time";
import type { LeagueCode, NewsCategory, NewsItem } from "./types";

/**
 * What the news lists show and in which order. Pure, like the rest of the
 * domain: the server layer fetches and caches articles, this decides which
 * ones a page gets to see.
 */

/** Articles published this recently lead every list; older ones follow only when the recent ones run short. */
export const NEWS_FRESHNESS_MS = 7 * 24 * 60 * 60_000;

/** Articles in a league feed at most. */
export const NEWS_FEED_LIMIT = 40;
/** Per-source ceilings, so one busy outlet cannot crowd the others out. */
export const NEWS_PER_SOURCE_FRESH = 12;
export const NEWS_PER_SOURCE_OLD = 3;
/** Articles listed under one match at most. */
export const MATCH_NEWS_LIMIT = 5;

export const NEWS_CATEGORY_LABELS_VI: Readonly<Record<NewsCategory, string>> = {
  news: "Tin",
  prediction: "Dự đoán",
  preview: "Trước trận",
  analysis: "Nhận định",
};

type Label = Exclude<NewsCategory, "news">;

/**
 * Words that mark an article as a prediction, a preview or punditry, in the
 * languages of the sources (English, Italian, Vietnamese). Vietnamese words
 * are written without marks because `text` arrives with its diacritics folded.
 *
 * Words that only sometimes carry the meaning are left out, because a wrong
 * label is worse than a missing one: `verdict` (also a legal ruling), `odds`
 * (also `at odds with`), `tips`, `đội hình` on its own, `trực tiếp` on its own.
 */
const LABEL_RULES: ReadonlyArray<{ category: Label; pattern: RegExp }> = [
  {
    category: "prediction",
    pattern: /\bpredict(?:ion|ions|ed|ing|s)?\b|best bets?|\bbetting\b|pronostic\w*|prevision\w*|scommess\w*|du doan|soi keo|keo nha cai|tip keo/i,
  },
  {
    category: "preview",
    pattern:
      /\bpreviews?\b|pre-?match|team news|how to watch|where to watch|tv channel|live stream|kick-?off time|line-?ups?|head-to-head|probable xi|expected xi|confirmed xi|starting xi|anteprima\w*|formazion\w*|dove veder\w*|diretta tv|truoc tran|tran dau hom nay|doi hinh ra san|doi hinh du kien|doi hinh chinh thuc|kenh phat song|xem o dau|link xem truc tiep/i,
  },
  {
    category: "analysis",
    pattern:
      /\banalys\w*|analyz\w*|opinion|talking points|ratings?\b|reviews?\b|lessons|tactical|explained|breakdown|debate|assess\w*|analisi|pagelle|giudizi\w*|verdetto|commento|nhan dinh|phan tich|danh gia|binh luan|nhan xet|cham diem|xep hang|sau tran|bai hoc/i,
  },
];

/** The first rule that matches wins, so a preview with a prediction in its title is a prediction. */
export function categorizeArticle(title: string, categories: readonly string[] = []): NewsCategory {
  const text = foldDiacritics(`${title} ${categories.join(" ")}`);
  return LABEL_RULES.find((rule) => rule.pattern.test(text))?.category ?? "news";
}

/** How a league is named in copy besides through its clubs: full name, abbreviation, nickname. */
const LEAGUE_TOPIC: Readonly<Record<LeagueCode, { anyCase: RegExp; upperCase?: RegExp }>> = {
  // `NHA` and `EPL` only in capitals: `nha` is the ordinary word for house.
  PL: { anyCase: /premier\s+league|ngoai\s+hang\s+anh/i, upperCase: /EPL|NHA/ },
  SA: { anyCase: /serie\s+a|seria\s+a|scudetto|vdqg\s+y/i },
  // `C1` only in capitals: lowercase `c1` matches model numbers and other noise.
  CL: { anyCase: /champions\s+league|uefa\s+champions/i, upperCase: /C1/ },
};

/** True when an article is about the league: it names the league, or one of the league's clubs. */
export function isAboutLeague(item: Pick<NewsItem, "title" | "summary" | "clubIds">, league: LeagueCode, categories: readonly string[] = []): boolean {
  const text = foldDiacritics(`${item.title} ${item.summary ?? ""} ${categories.join(" ")}`);
  return (
    LEAGUE_TOPIC[league].anyCase.test(text) ||
    LEAGUE_TOPIC[league].upperCase?.test(text) ||
    item.clubIds.some((clubId) => clubLeague(clubId) === league)
  );
}

/** Published within the freshness window. An article without a date cannot claim to be fresh. */
export function isFreshNews(item: Pick<NewsItem, "publishedAt">, nowMs: number): boolean {
  const publishedAtMs = toInstantMs(item.publishedAt);
  return publishedAtMs !== null && nowMs - publishedAtMs <= NEWS_FRESHNESS_MS;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** The civil day in Vietnam, as a plain number so two days can be subtracted. */
function vietnamDay(ms: number): number {
  const time = vietnamTime(ms);
  return Date.UTC(time.year, time.month - 1, time.day) / DAY_MS;
}

/**
 * How long ago an instant was, in words: `45 phút trước`, `3 giờ trước`,
 * `Hôm qua`, `2 tuần trước`. Days are counted in Vietnam time, like every
 * other time the app shows.
 */
export function relativeTimeVi(instant: string | number | Date | null | undefined, nowMs: number): string {
  const ms = toInstantMs(instant);
  if (ms === null) {
    return "Chưa rõ thời gian";
  }
  const elapsed = Math.max(0, nowMs - ms);
  if (elapsed < MINUTE_MS) {
    return "Vừa đăng";
  }
  if (elapsed < DAY_MS) {
    return elapsed < HOUR_MS ? `${Math.floor(elapsed / MINUTE_MS)} phút trước` : `${Math.floor(elapsed / HOUR_MS)} giờ trước`;
  }
  const days = vietnamDay(nowMs) - vietnamDay(ms);
  if (days === 1) {
    return "Hôm qua";
  }
  if (days < 7) {
    return `${days} ngày trước`;
  }
  if (days < 30) {
    return `${Math.floor(days / 7)} tuần trước`;
  }
  if (days < 365) {
    return `${Math.floor(days / 30)} tháng trước`;
  }
  return `${Math.floor(days / 365)} năm trước`;
}

/** The exact publication time, for the tooltip behind a relative age. */
export function publishedAtTitleVi(instant: string | number | Date | null | undefined): string {
  return toInstantMs(instant) === null ? "" : `Đăng lúc ${formatDateTimeVi(instant)}`;
}

/** Newest first. An article without a date goes last: nothing says where else it belongs. */
export function newestFirst(a: Pick<NewsItem, "publishedAt" | "source" | "id">, b: Pick<NewsItem, "publishedAt" | "source" | "id">): number {
  const difference = (toInstantMs(b.publishedAt) ?? -Infinity) - (toInstantMs(a.publishedAt) ?? -Infinity);
  if (difference !== 0 && !Number.isNaN(difference)) {
    return difference;
  }
  return a.source.id.localeCompare(b.source.id) || a.id.localeCompare(b.id);
}

/** Keeps at most `limit` articles per source, in the order given. */
export function capPerSource(items: readonly NewsItem[], limit: number): NewsItem[] {
  const taken = new Map<string, number>();
  return items.filter((item) => {
    const count = taken.get(item.source.id) ?? 0;
    if (count >= limit) {
      return false;
    }
    taken.set(item.source.id, count + 1);
    return true;
  });
}

/**
 * The league's feed: the week's articles, newest first and with no outlet
 * contributing more than its share, then a few older ones when the week was
 * quiet. Their stated age is what tells the reader they are old.
 */
export function buildNewsFeed(items: readonly NewsItem[], nowMs: number, limit = NEWS_FEED_LIMIT): NewsItem[] {
  const byRecency = (a: NewsItem, b: NewsItem) => newestFirst(a, b);
  const fresh = capPerSource(
    items.filter((item) => isFreshNews(item, nowMs)).sort(byRecency),
    NEWS_PER_SOURCE_FRESH,
  );
  const older = capPerSource(
    items.filter((item) => !isFreshNews(item, nowMs)).sort(byRecency),
    NEWS_PER_SOURCE_OLD,
  );
  return [...fresh, ...older].slice(0, limit);
}

/** The articles of the week that mention any of `clubIds`, newest first, at most `limit` of them. */
export function newsForMatch(
  items: readonly NewsItem[],
  clubIds: readonly number[],
  nowMs: number,
  limit = MATCH_NEWS_LIMIT,
): NewsItem[] {
  const clubs = new Set(clubIds);
  return items
    .filter((item) => isFreshNews(item, nowMs) && item.clubIds.some((clubId) => clubs.has(clubId)))
    .sort((a, b) => newestFirst(a, b))
    .slice(0, limit);
}
