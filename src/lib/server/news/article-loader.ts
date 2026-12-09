/**
 * The in-app article reader's server side: resolve an item from the app's own
 * feeds, fetch its page with strict limits, extract clean text blocks, and
 * hand the reader either Vietnamese text or a clear reason why not.
 *
 * Safety posture (design decision D6):
 * - The fetcher never sees a user-controlled URL. It only fetches the `link`
 *   of an item that came from the app's own RSS feeds, resolved by
 *   `articleKey` — anything else is a 404 at the page, with no request made.
 * - Redirects are followed by hand, at most three hops, and every hop must be
 *   HTTP(S) to a public host: loopback, private and link-local addresses are
 *   refused, so a feed can never point the server at itself or at the network.
 * - Downloads are capped in bytes and seconds; the extracted content is plain
 *   text blocks, so no publisher markup ever reaches React.
 */
import "server-only";

import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { getSharedCache, type Cached } from "../cache";
import { translationService } from "../translation";
import { TranslationError } from "../translation/client";
import { getNews } from "./index";
import type { LeagueCode, NewsItem } from "@/lib/domain/types";

/** One readable paragraph of the article, as clean text. */
export interface ArticleBlock {
  type: "p" | "h2" | "blockquote";
  text: string;
}

/** What the reader page renders, including the graceful degraded states. */
export interface LoadedArticle {
  item: NewsItem;
  /** `ok`: full text (translated when it was foreign). The others explain themselves in Vietnamese on the page. */
  status: "ok" | "extraction_failed" | "translation_unavailable";
  /** The headline to display: the Vietnamese translation when there is one. */
  title: string;
  /** The summary to display under the headline. */
  summary: string | null;
  /** Clean text blocks, only for `ok`. */
  blocks: ArticleBlock[];
  /** True when the text below is a translation of a foreign-language article. */
  translated: boolean;
  /** True when the article was longer than the reader shows. */
  truncated: boolean;
}

/** The extracted, sanitized article body, before translation. */
interface ExtractedBody {
  title: string;
  blocks: ArticleBlock[];
  truncated: boolean;
}

/** Publisher fetch limits: 10 s to answer, 2 MB at most, 3 redirects at most. */
const FETCH_TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/** Reader extraction quality gates. */
export const EXTRACTION_MIN_CHARS = 200;
export const EXTRACTION_MAX_CHARS = 14_000;

/** The full-article translation timeout: one page load, one article, no streaming. */
export const ARTICLE_TRANSLATION_TIMEOUT_MS = 25_000;

/** How long an extraction stands in for its publisher page. */
export const EXTRACTION_TTL_MS = 60 * 60_000;

const USER_AGENT = "TranCauTamDiem/1.0 (+https://github.com/jamestran1/tran-cau-tam-diem; in-app article reader)";

/** Pages that answer with a wall instead of an article, as plain copy. */
const BOT_WALL_PATTERN =
  /just a moment|enable javascript|please enable cookies|verify you are a human|are you a robot|captcha|access denied|unusual traffic|subscribe to continue|sign in to continue|create an account to continue|this article is for subscribers|chu\s*c\s*nh\s*s\s*a\s*v\s*ui/i;

const BLOCK_TYPES: Readonly<Record<string, ArticleBlock["type"]>> = {
  p: "p",
  h2: "h2",
  h3: "h2",
  blockquote: "blockquote",
};

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A host the server must never fetch: loopback, private, or link-local space. */
function isForbiddenHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "0.0.0.0") {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [first, second] = [Number(ipv4[1]), Number(ipv4[2])];
    if (first === 127 || first === 10 || first === 0) {
      return true;
    }
    if (first === 192 && second === 168) {
      return true;
    }
    if (first === 172 && second >= 16 && second <= 31) {
      return true;
    }
    if (first === 169 && second === 254) {
      return true;
    }
  }
  if (host.startsWith("[")) {
    const ipv6 = host.slice(1, -1);
    if (ipv6 === "::1" || ipv6 === "::" || ipv6.startsWith("fc") || ipv6.startsWith("fd") || ipv6.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}

/** Reads a response body in chunks, refusing anything past the byte cap. */
async function readBounded(response: Response): Promise<string | null> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    return null;
  }
  const body = response.body;
  if (!body) {
    return null;
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return text;
    }
    received += value.byteLength;
    if (received > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * The page's HTML, following redirects by hand so every hop passes the same
 * checks a first-party URL would. Anything forbidden or oversized answers
 * null — a failed extraction, never an error.
 */
async function fetchArticleHtml(link: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (isForbiddenHost(url.hostname)) {
      return null;
    }
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml" },
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      return null;
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return null;
      }
      try {
        url = new URL(location, url);
      } catch {
        return null;
      }
      continue;
    }
    if (!response.ok) {
      return null;
    }
    return await readBounded(response);
  }
  return null;
}

/** Turns the publisher's markup into clean, flat text blocks: paragraphs, subheads, quotes. Nothing else survives. */
function extractBody(html: string): ExtractedBody | null {
  let parsed: { title?: string; content?: string } | null = null;
  try {
    const reader = new Readability(parseHTML(html).document);
    parsed = reader.parse() as { title?: string; content?: string } | null;
  } catch {
    return null;
  }
  if (!parsed?.content) {
    return null;
  }
  const blocks: ArticleBlock[] = [];
  let total = 0;
  let truncated = false;
  try {
    const { document } = parseHTML(parsed.content);
    // Reader output wraps the article in containers; walk every readable
    // element in order and keep the outermost one (a quote wins over the
    // paragraphs inside it).
    const readable = Array.from(document.querySelectorAll("p, h2, h3, blockquote"));
    for (const node of readable) {
      const type = BLOCK_TYPES[node.tagName.toLowerCase()];
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      const nested = node.parentElement?.closest("p, h2, h3, blockquote") !== null;
      if (!type || nested || text === "") {
        continue;
      }
      if (total + text.length > EXTRACTION_MAX_CHARS) {
        truncated = true;
        break;
      }
      total += text.length;
      blocks.push({ type, text });
    }
  } catch {
    return null;
  }
  const readable = parsed.title?.trim() ?? "";
  const sample = `${readable}\n${blocks.map((block) => block.text).join("\n")}`.slice(0, 800);
  const length = blocks.reduce((sum, block) => sum + block.text.length, 0);
  if (length < EXTRACTION_MIN_CHARS || BOT_WALL_PATTERN.test(sample)) {
    return null;
  }
  return { title: readable || "", blocks, truncated };
}

/** The extraction, cached briefly: a popular article costs its publisher one fetch per hour, not one per reader. */
function getExtractedBody(item: NewsItem): Promise<Cached<ExtractedBody | null>> {
  return getSharedCache().get(`article-extract:${item.id}`, EXTRACTION_TTL_MS, async () =>
    extractBody((await fetchArticleHtml(item.link)) ?? ""),
  );
}

/**
 * The article for the reader page, or null when `key` names nothing in the
 * league's feeds — the page answers that with a 404 and fetches nothing.
 */
export async function loadArticle(league: LeagueCode, key: string): Promise<LoadedArticle | null> {
  const news = await getNews(league);
  const item = news.data.items.find((candidate) => candidate.articleKey === key);
  if (!item) {
    return null;
  }

  const extracted = await getExtractedBody(item);
  if (!extracted.data) {
    return {
      item,
      status: "extraction_failed",
      title: item.title,
      summary: item.summary,
      blocks: [],
      translated: false,
      truncated: false,
    };
  }

  const source: ExtractedBody = extracted.data;
  if (item.language === "vi") {
    // Already the reader's language: no translation, no provider call.
    return {
      item,
      status: "ok",
      title: item.title,
      summary: item.summary,
      blocks: source.blocks,
      translated: false,
      truncated: source.truncated,
    };
  }

  try {
    const article = await translationService.translateArticle(item.id, source.title || item.originalTitle, source.blocks, ARTICLE_TRANSLATION_TIMEOUT_MS);
    return {
      item,
      status: "ok",
      title: article.title,
      summary: item.summary,
      blocks: article.blocks.map((text, index) => ({ type: source.blocks[index]?.type ?? "p", text })),
      translated: true,
      truncated: source.truncated,
    };
  } catch (error) {
    // Configured-but-down and not-configured read the same on the page: the
    // original is on the other side of the outbound link.
    if (!(error instanceof TranslationError)) {
      console.warn(`[article] translation failed for ${item.id}:`, describeError(error));
    }
    return {
      item,
      status: "translation_unavailable",
      title: item.title,
      summary: item.summary,
      blocks: [],
      translated: false,
      truncated: false,
    };
  }
}
