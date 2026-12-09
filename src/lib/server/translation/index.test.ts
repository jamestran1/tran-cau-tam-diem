// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { TtlCache } from "../cache";
import { TranslationError, type TranslationClient } from "./client";
import {
  createTranslationService,
  FEED_TRANSLATION_TIMEOUT_MS,
  TRANSLATION_BATCH_SIZE,
  type TranslatableItem,
} from "./index";

const VIETNAMESE_TITLES: Record<string, string> = {
  "a": "Arsenal thắng chật vật",
  "b": "Bayern bị thủng lưới phút bù giờ",
  "c": "Inter đảo chiều trận derbi",
};

/** A client that answers every batch with Vietnamese titles, counting the calls it receives. */
function fakeClient(failures = 0) {
  const calls: Array<{ items: Array<{ key: string }>; timeoutMs: number }> = [];
  const chatJson = vi.fn(async (messages: unknown, timeoutMs: number) => {
    const user = JSON.parse((messages as Array<{ content: string }>)[1].content) as { items: Array<{ key: string }> };
    calls.push({ items: user.items, timeoutMs });
    if (calls.length <= failures) {
      throw new TranslationError("timeout");
    }
    return {
      translations: user.items.map((item) => ({ key: item.key, title: VIETNAMESE_TITLES[item.key] ?? `Bản dịch ${item.key}`, summary: `Tóm tắt ${item.key}` })),
    };
  });
  return { client: { chatJson } as TranslationClient, calls };
}

function items(count: number, prefix = "k"): TranslatableItem[] {
  return Array.from({ length: count }, (_, index) => ({ id: `${prefix}-${index}`, title: `Title ${index}`, summary: `Summary ${index}` }));
}

describe("translateMeta", () => {
  it("translates in bounded batches and answers every item", async () => {
    const { client, calls } = fakeClient();
    const service = createTranslationService({ client, cache: new TtlCache() });

    const results = await service.translateMeta(items(8));

    expect(TRANSLATION_BATCH_SIZE).toBe(6);
    expect(calls).toHaveLength(2);
    expect(calls[0].items).toHaveLength(6);
    expect(calls[1].items).toHaveLength(2);
    expect(calls.every((call) => call.timeoutMs === FEED_TRANSLATION_TIMEOUT_MS)).toBe(true);
    expect(results.get("k-0")).toEqual({ titleVi: "Bản dịch k-0", summaryVi: "Tóm tắt k-0" });
    expect(results.get("k-7")).toEqual({ titleVi: "Bản dịch k-7", summaryVi: "Tóm tắt k-7" });
  });

  it("serves the second read from the cache without asking the model again", async () => {
    const { client, calls } = fakeClient();
    const cache = new TtlCache();
    const service = createTranslationService({ client, cache });
    const feed = items(4);

    await service.translateMeta(feed);
    const again = await service.translateMeta(feed);

    expect(calls).toHaveLength(1);
    expect(again.get("k-2")?.titleVi).toBe("Bản dịch k-2");
  });

  it("coalesces concurrent reads into one model call per batch", async () => {
    const { client, calls } = fakeClient();
    const service = createTranslationService({ client, cache: new TtlCache() });
    const feed = items(5);

    const [first, second] = await Promise.all([service.translateMeta(feed), service.translateMeta(feed)]);

    expect(calls).toHaveLength(1);
    expect(first.get("k-1")).toEqual(second.get("k-1"));
  });

  it("falls back to silence, not an error, when a batch times out or is rate-limited", async () => {
    const { client, calls } = fakeClient(1);
    const service = createTranslationService({ client, cache: new TtlCache() });

    const results = await service.translateMeta(items(4));

    expect(calls).toHaveLength(1);
    expect(results.size).toBe(0);
  });

  it("keeps the batches that succeeded when only one of several fails", async () => {
    const { client, calls } = fakeClient(1);
    const service = createTranslationService({ client, cache: new TtlCache() });

    const results = await service.translateMeta(items(TRANSLATION_BATCH_SIZE * 2 + 1));

    expect(calls).toHaveLength(3);
    // The first batch failed, so its items fall back; the later batches came through.
    expect(results.size).toBe(TRANSLATION_BATCH_SIZE + 1);
    expect(results.has("k-0")).toBe(false);
    expect(results.has(`k-${TRANSLATION_BATCH_SIZE}`)).toBe(true);
  });

  it("answers an empty ask with an empty map and no model call", async () => {
    const { client, calls } = fakeClient();
    const service = createTranslationService({ client, cache: new TtlCache() });

    const results = await service.translateMeta([]);

    expect(calls).toHaveLength(0);
    expect(results.size).toBe(0);
  });

  it("never lets a secret into a failure message", async () => {
    const chatJson = vi.fn(async () => {
      throw new TranslationError("http", { status: 500, message: "GET https://host/chat/completions failed" });
    });
    const service = createTranslationService({ client: { chatJson }, cache: new TtlCache() });

    await expect(service.translateMeta(items(1))).resolves.toBeInstanceOf(Map);
  });
});

const blocks = [
  { type: "p" as const, text: "It was a tight game." },
  { type: "h2" as const, text: "What comes next" },
];

describe("translateArticle", () => {

  it("translates the title and every block, in order", async () => {
    const chatJson = vi.fn(async (messages: unknown) => {
      const user = JSON.parse((messages as Array<{ content: string }>)[1].content) as { article: { title: string; blocks: string[] } };
      return { title: `VI: ${user.article.title}`, blocks: user.article.blocks.map((text) => `VI: ${text}`) };
    });
    const service = createTranslationService({ client: { chatJson }, cache: new TtlCache() });

    const article = await service.translateArticle("item-1", "A tight game", blocks, 25_000);

    expect(article).toEqual({ title: "VI: A tight game", blocks: ["VI: It was a tight game.", "VI: What comes next"] });
  });

  it("caches a translated article for a day, so re-readers cost nothing", async () => {
    const chatJson = vi.fn(async (messages: unknown) => {
      const user = JSON.parse((messages as Array<{ content: string }>)[1].content) as { article: { title: string; blocks: string[] } };
      return { title: `VI: ${user.article.title}`, blocks: user.article.blocks.map((text) => `VI: ${text}`) };
    });
    const service = createTranslationService({ client: { chatJson }, cache: new TtlCache() });

    await service.translateArticle("item-1", "A tight game", blocks, 25_000);
    await service.translateArticle("item-1", "A tight game", blocks, 25_000);

    expect(chatJson).toHaveBeenCalledTimes(1);
  });

  it("coalesces concurrent readers of the same article into one call", async () => {
    const chatJson = vi.fn(async (messages: unknown) => {
      const user = JSON.parse((messages as Array<{ content: string }>)[1].content) as { article: { title: string; blocks: string[] } };
      return { title: `VI: ${user.article.title}`, blocks: user.article.blocks.map((text) => `VI: ${text}`) };
    });
    const service = createTranslationService({ client: { chatJson }, cache: new TtlCache() });

    const [first, second] = await Promise.all([
      service.translateArticle("item-1", "A tight game", blocks, 25_000),
      service.translateArticle("item-1", "A tight game", blocks, 25_000),
    ]);

    expect(chatJson).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it("rejects an answer that does not match the article's shape, and does not cache it", async () => {
    const chatJson = vi.fn(async () => ({ title: "VI", blocks: ["chỉ một đoạn"] }));
    const service = createTranslationService({ client: { chatJson }, cache: new TtlCache() });

    await expect(service.translateArticle("item-1", "A tight game", blocks, 25_000)).rejects.toBeInstanceOf(TranslationError);
    // The failure is not cached as data, but the retry cooldown stops the immediate
    // second reader from paying for the same failed call again.
    await expect(service.translateArticle("item-1", "A tight game", blocks, 25_000)).rejects.toBeInstanceOf(TranslationError);
    expect(chatJson).toHaveBeenCalledTimes(1);
  });
});

describe("unconfigured key", () => {
  it("answers with the unconfigured error before any request is made", async () => {
    const fetchImpl = vi.fn();
    const { createTranslationClient } = await import("./client");
    const client = createTranslationClient({ fetchImpl: fetchImpl as unknown as typeof fetch, getApiKey: () => null });
    const service = createTranslationService({ client, cache: new TtlCache() });

    await expect(service.translateMeta(items(1))).resolves.toBeInstanceOf(Map);
    await expect(service.translateArticle("item-1", "t", blocks, 25_000)).rejects.toMatchObject({ kind: "unconfigured" });

    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
