/**
 * The translation service: what gets translated, what it costs, and what it
 * falls back to.
 *
 * Everything runs through the isolated translation cache (24h, single-flight,
 * per-item keys), so a burst of readers of the same headline or the same
 * article costs one LLM call — and a provider outage costs one attempt per
 * cooldown, never a page failure. Callers treat a missing result as "show the
 * original text".
 */
import "server-only";

import { createHash } from "node:crypto";
import { getTranslationCache, TtlCache } from "../cache";
import { createTranslationClient, TranslationError, type TranslationClient } from "./client";

/** Translations stay good for a day: feeds move faster than that, prices do not. */
export const TRANSLATION_CACHE_TTL_MS = 24 * 60 * 60_000;

/**
 * Headlines and summaries travel to the model in batches of this size. Small
 * on purpose: a thinking model answers a handful of headlines well inside the
 * batch timeout, where a long list drifts past it.
 */
export const TRANSLATION_BATCH_SIZE = 6;

/** At most this many batches are in flight at once. */
export const TRANSLATION_BATCH_CONCURRENCY = 2;

/** The cache-key namespace of a translated feed item's headline and summary. */
export const TRANSLATION_META_KEY_PREFIX = "tr:meta:";

/** The cache-key namespace of a translated full article. */
export const TRANSLATION_ARTICLE_KEY_PREFIX = "tr:article:";

export interface TranslatedMeta {
  titleVi: string;
  summaryVi: string;
}

/** The part of a feed item the translator needs. */
export interface TranslatableItem {
  id: string;
  title: string;
  /** Empty when the feed sent no summary. */
  summary: string;
}

/** One structured paragraph of an article, as extracted from the publisher's page. */
export interface TranslationBlock {
  type: "p" | "h2" | "blockquote";
  text: string;
}

export interface TranslatedArticle {
  title: string;
  /** The translated blocks, in the same order as the source blocks. */
  blocks: string[];
}

export interface TranslationDeps {
  client?: TranslationClient;
  cache?: TtlCache;
}

export interface TranslationService {
  /**
   * Translates headlines and summaries into Vietnamese. Returns entries only
   * for the items it could translate; anything absent is a call to fall back
   * to the original text.
   */
  translateMeta(items: readonly TranslatableItem[]): Promise<Map<string, TranslatedMeta>>;
  /** Translates a whole article's title and blocks, in order. Throws on failure. */
  translateArticle(itemId: string, title: string, blocks: readonly TranslationBlock[], timeoutMs: number): Promise<TranslatedArticle>;
}

const SYSTEM_PROMPT = [
  "Bạn là biên tập viên bản dịch tiếng Việt của một trang tin bóng đá.",
  "Dịch các bản tin bóng đá đưa cho bạn sang tiếng Việt tự nhiên, đúng văn phong báo bóng đá Việt Nam.",
  "Quy tắc bắt buộc:",
  "- Giữ nguyên tên riêng câu lạc bộ, cầu thủ, huấn luyện viên, sân vận động và giải đấu bằng chữ Latinh (Arsenal, Kim Min-jae, Allianz Arena) — không dịch, không phiên âm mới.",
  "- Dùng thuật ngữ bóng đá Việt Nam quen thuộc (ví dụ: sa lưới, phản công, phòng ngự, sút phạt đền, vòng bảng, việt vị).",
  "- Giữ nguyên ý và độ dài tương đối của bản gốc, không bình luận thêm, không lược bớt thông tin.",
  '- Chỉ trả về đúng một đối tượng JSON theo schema được yêu cầu, không thêm bất kỳ chữ nào khác.',
].join("\n");

/** Builds the service. `client` and `cache` are injectable so tests can rehearse failures. */
export function createTranslationService(deps: TranslationDeps = {}): TranslationService {
  const client = deps.client ?? createTranslationClient();
  const cache = deps.cache ?? getTranslationCache();

  // One LLM call per batch, shared by every concurrent caller that arrives
  // while it is running, even across services built separately.
  const inflightBatches = new Map<string, Promise<Map<string, TranslatedMeta>>>();

  const metaKeyOf = (itemId: string): string => `${TRANSLATION_META_KEY_PREFIX}${itemId}`;
  const batchKeyOf = (items: readonly TranslatableItem[]): string =>
    createHash("sha256")
      .update(items.map((item) => item.id).join("|"))
      .digest("hex")
      .slice(0, 32);

  const askBatch = async (batch: readonly TranslatableItem[]): Promise<Map<string, TranslatedMeta>> => {
    const key = batchKeyOf(batch);
    const inflight = inflightBatches.get(key);
    if (inflight) {
      return inflight;
    }
    const attempt = (async () => {
      const payload = await client.chatJson(
        [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: JSON.stringify({
              task: 'Dịch "title" và "summary" của từng mục sang tiếng Việt.',
              schema: { translations: [{ key: "mã mục", title: "tiêu đề tiếng Việt", summary: "tóm tắt tiếng Việt" }] },
              items: batch.map((item) => ({ key: item.id, title: item.title, summary: item.summary })),
            }),
          },
        ],
        FEED_TRANSLATION_TIMEOUT_MS,
      );
      const translations = readMetaPayload(payload, batch);
      // Store each item under its own key, so partial batches survive and later
      // readers pay nothing. Writing through `get` keeps single-flight per item.
      await Promise.all(
        batch
          .filter((item) => translations.has(item.id))
          .map((item) =>
            cache.get(metaKeyOf(item.id), TRANSLATION_CACHE_TTL_MS, async () => translations.get(item.id) as TranslatedMeta),
          ),
      );
      return translations;
    })();
    inflightBatches.set(key, attempt);
    try {
      return await attempt;
    } finally {
      inflightBatches.delete(key);
    }
  };

  return {
    async translateMeta(items) {
      if (items.length === 0) {
        return new Map();
      }
      const results = new Map<string, TranslatedMeta>();

      // What the cache already holds: free, and the reason a busy feed is cheap.
      const misses: TranslatableItem[] = [];
      for (const item of items) {
        const cached = cache.peek<TranslatedMeta>(metaKeyOf(item.id));
        if (cached) {
          results.set(item.id, cached.data);
        } else {
          misses.push(item);
        }
      }

      // Only cache misses travel to the model, in bounded batches, at most two at a time.
      for (let start = 0; start < misses.length; start += TRANSLATION_BATCH_SIZE) {
        const batch = misses.slice(start, start + TRANSLATION_BATCH_SIZE);
        try {
          const translated = await askBatch(batch);
          for (const [itemId, meta] of translated) {
            results.set(itemId, meta);
          }
        } catch (error) {
          // A batch that fails (unconfigured, timeout, rate limit, malformed)
          // falls back item by item: the feed still shows original text.
          console.warn(`[translation] batch unavailable:`, describeError(error));
        }
      }
      return results;
    },

    async translateArticle(itemId, title, blocks, timeoutMs) {
      const key = `${TRANSLATION_ARTICLE_KEY_PREFIX}${itemId}`;
      // The cache's single-flight coalesces concurrent readers of one article
      // into one call; a failed attempt is retried after the cooldown, never
      // cached as a failure.
      const cached = await cache.get(key, TRANSLATION_CACHE_TTL_MS, async () => {
        const attempt = async () =>
          readArticlePayload(
            await client.chatJson(
              [
                { role: "system", content: SYSTEM_PROMPT },
                {
                  role: "user",
                  content: JSON.stringify({
                    task: 'Dịch tiêu đề và từng đoạn của bài báo bóng đá sang tiếng Việt. Trả về đủ số đoạn, đúng thứ tự.',
                    schema: { title: "tiêu đề tiếng Việt", blocks: ["đoạn 1", "đoạn 2"] },
                    article: { title, blocks: blocks.map((block) => block.text) },
                  }),
                },
              ],
              timeoutMs,
            ),
            blocks,
          );
        try {
          return await attempt();
        } catch (error) {
          // Provider bursts are brief; a refused call is worth one immediate
          // retry before the reader shows the fallback view.
          if (error instanceof TranslationError && (error.kind === "rate_limited" || error.kind === "http")) {
            return await attempt();
          }
          throw error;
        }
      });
      return cached.data;
    },
  };
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The feed batch's answer: a JSON object with one entry per translated item. Anything unparseable is lost, not fatal. */
function readMetaPayload(payload: unknown, batch: readonly TranslatableItem[]): Map<string, TranslatedMeta> {
  if (typeof payload !== "object" || payload === null) {
    throw new TranslationError("invalid_response", { message: "Translation answer is not an object" });
  }
  // The provider is asked for { "translations": [...] }, but a JSON-object
  // constraint sometimes makes it wrap the bare array as {"0": …, "1": …};
  // both readings are accepted.
  let entries: unknown[];
  if (Array.isArray((payload as { translations?: unknown }).translations)) {
    entries = (payload as { translations: unknown[] }).translations;
  } else {
    const values = Object.values(payload as Record<string, unknown>);
    if (values.length === 0 || !values.every((value) => typeof value === "object" && value !== null)) {
      throw new TranslationError("invalid_response", { message: "Translation answer is not a translations array" });
    }
    entries = values;
  }
  const known = new Set(batch.map((item) => item.id));
  const results = new Map<string, TranslatedMeta>();
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const { key, title, summary } = entry as { key?: unknown; title?: unknown; summary?: unknown };
    if (typeof key !== "string" || !known.has(key) || typeof title !== "string" || title.trim() === "") {
      continue;
    }
    results.set(key, { titleVi: title, summaryVi: typeof summary === "string" ? summary : "" });
  }
  return results;
}

/** The article's answer: a translated title and as many blocks as were sent, in order. */
function readArticlePayload(payload: unknown, blocks: readonly TranslationBlock[]): TranslatedArticle {
  if (typeof payload !== "object" || payload === null) {
    throw new TranslationError("invalid_response", { message: "Translation answer is not an object" });
  }
  const { title, blocks: blockTexts } = payload as { title?: unknown; blocks?: unknown };
  if (typeof title !== "string" || title.trim() === "" || !Array.isArray(blockTexts) || blockTexts.length !== blocks.length) {
    throw new TranslationError("invalid_response", { message: "Translation answer does not match the article's shape" });
  }
  for (const text of blockTexts) {
    if (typeof text !== "string") {
      throw new TranslationError("invalid_response", { message: "Translation answer has a non-text block" });
    }
  }
  return { title, blocks: blockTexts };
}

/** The feed-translation timeout: tight, but roomier than a small batch needs to answer. */
export const FEED_TRANSLATION_TIMEOUT_MS = 20_000;

/** The app's translation service, sharing the process-wide translation cache. */
export const translationService: TranslationService = createTranslationService();
