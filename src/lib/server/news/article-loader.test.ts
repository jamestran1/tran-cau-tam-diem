// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TranslationError } from "../translation/client";
import type { NewsItem } from "@/lib/domain/types";
import { EXTRACTION_MAX_CHARS, EXTRACTION_MIN_CHARS, loadArticle } from "./article-loader";
import { getNews } from "./index";
import { articleKeyOf } from "./mapper";

vi.mock("./index", () => ({ getNews: vi.fn() }));
vi.mock("../translation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../translation")>();
  return { ...actual, translationService: { ...actual.translationService, translateArticle: vi.fn() } };
});

import { translationService } from "../translation";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

let sequence = 0;

function item(overrides: Partial<NewsItem> = {}): NewsItem {
  sequence += 1;
  const id = `bbc-pl:https://publisher.example/story-${sequence}`;
  return {
    id,
    articleKey: articleKeyOf(id),
    title: "A headline from the feed",
    originalTitle: "A headline from the feed",
    link: `https://publisher.example/story-${sequence}`,
    publishedAt: "2026-12-06T09:00:00Z",
    source: { id: "bbc-pl", name: "BBC Sport" },
    summary: "A short summary of the story.",
    category: "news",
    clubIds: [57],
    language: "en",
    translated: false,
    ...overrides,
  };
}

function newsOf(items: NewsItem[]) {
  return { data: { items, sources: [] }, fetchedAt: "2026-12-06T10:00:00.000Z", stale: false };
}

const paragraph = (text: string) => `<p>${text}</p>`;

/** A plain, readable article page with a script and an inline handler that must never reach the blocks. */
const readablePage = `<!doctype html><html><head><title>Match report</title></head><body>
<nav><a href="/">Home</a><script>alert('xss-payload')</script></nav>
<article>
<h1>Match report headline</h1>
${paragraph("Arsenal beat Bayern 2-1 in a tense European night, with the winner arriving late in the second half through a well-worked corner routine.")}
<h2>What decided it</h2>
${paragraph("The home side pressed high for an hour, forcing turnover after turnover, until the visitors' midfield simply ran out of answers andlegs gave way.")}
<blockquote>The best team won, and it was not close — that is the honest reading of the night.</blockquote>
${paragraph("Substitutions changed the game; the coach's double swap on the hour mark gave the side fresh legs where it mattered most.")}
</article>
<footer><p onclick="stealCookies()">Footer copy that Readability strips away entirely.</p></footer>
</body></html>`;

function htmlResponse(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { "content-type": "text/html", ...headers } });
}

/** A fetch that serves one page per URL, recording every request it receives. */
function fetchServing(pages: Record<string, Response | Error>) {
  const fetchMock = vi.fn(async (url: URL | string) => {
    const href = typeof url === "string" ? url : url.href;
    const next = pages[href];
    if (next instanceof Error) {
      throw next;
    }
    if (!next) {
      throw new Error(`unexpected fetch of ${href}`);
    }
    return next;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("loadArticle", () => {
  beforeEach(() => {
    vi.mocked(getNews).mockReset();
    vi.mocked(translationService.translateArticle).mockReset();
    // Default: a translator that hands the text back unchanged, so extraction
    // tests can watch the blocks whatever the source language.
    vi.mocked(translationService.translateArticle).mockImplementation(async (_itemId, title, blocks) => ({
      title,
      blocks: blocks.map((block) => block.text),
    }));
  });

  it("extracts clean text blocks, with no script or handler markup anywhere", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    fetchServing({ [`https://publisher.example/story-${sequence}`]: htmlResponse(200, readablePage) });

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({ status: "ok", translated: true });
    expect(article?.blocks.length).toBeGreaterThanOrEqual(4);
    expect(["p", "h2", "blockquote"]).toContain(article?.blocks[0].type);
    expect(article?.blocks.some((block) => block.type === "p")).toBe(true);
    expect(article?.blocks.some((block) => block.type === "h2")).toBe(true);
    expect(article?.blocks.some((block) => block.type === "blockquote")).toBe(true);
    const everything = JSON.stringify(article?.blocks);
    expect(everything).not.toContain("xss-payload");
    expect(everything).not.toContain("stealCookies");
    expect(everything).not.toContain("<");
  });

  it("answers null for an unknown key without fetching anything", async () => {
    vi.mocked(getNews).mockResolvedValue(newsOf([item()]));
    const fetchMock = fetchServing({});

    const article = await loadArticle("PL", "not-a-known-key0");

    expect(article).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses to fetch a private or loopback address", async () => {
    const story = item({ link: "http://127.0.0.1/secret", id: "bbc-pl:http://127.0.0.1/secret" });
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    const fetchMock = fetchServing({});

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({ status: "extraction_failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a redirect off the public internet", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    const fetchMock = fetchServing({
      [`https://publisher.example/story-${sequence}`]: htmlResponse(302, "", { location: "http://10.0.0.5/inner" }),
    });

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({ status: "extraction_failed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses a redirect to a non-HTTP scheme", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    const fetchMock = fetchServing({
      [`https://publisher.example/story-${sequence}`]: htmlResponse(302, "", { location: "file:///etc/passwd" }),
    });

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({ status: "extraction_failed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a paywall or bot wall, and a body too short to be an article", async () => {
    const paywalled = item();
    const short = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([paywalled, short]));
    fetchServing({
      [`https://publisher.example/story-${sequence - 1}`]: htmlResponse(
        200,
        `<!doctype html><html><body><div><p>Subscribe to continue reading this article.</p></div></body></html>`,
      ),
      [`https://publisher.example/story-${sequence}`]: htmlResponse(
        200,
        `<!doctype html><html><body><article><p>Only a teaser line here.</p></article></body></html>`,
      ),
    });

    expect(await loadArticle("PL", paywalled.articleKey)).toMatchObject({ status: "extraction_failed" });
    expect(await loadArticle("PL", short.articleKey)).toMatchObject({ status: "extraction_failed" });
  });

  it("passes a Vietnamese article through without calling the translator", async () => {
    const story = item({ language: "vi", title: "VnExpress: Quỷ đỏ thắng dây dây", originalTitle: "Quỷ đỏ thắng thuyết phục" });
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    fetchServing({ [`https://publisher.example/story-${sequence}`]: htmlResponse(200, readablePage) });

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({ status: "ok", translated: false, title: "VnExpress: Quỷ đỏ thắng dây dây" });
    expect(article?.blocks.length).toBeGreaterThanOrEqual(4);
    expect(translationService.translateArticle).not.toHaveBeenCalled();
  });

  it("translates a foreign article, and the second read costs neither a fetch nor a translation call", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    const fetchMock = fetchServing({ [`https://publisher.example/story-${sequence}`]: htmlResponse(200, readablePage) });
    vi.mocked(translationService.translateArticle).mockResolvedValue({
      title: "Bản dịch: Màn trình diễn châu Âu",
      blocks: ["Arsenal thắng Bayern 2-1 trong một đêm châu Âu kịch tính.", "Phút 88 định đoạt tất cả."],
    });

    const first = await loadArticle("PL", story.articleKey);
    const second = await loadArticle("PL", story.articleKey);

    expect(first).toMatchObject({ status: "ok", translated: true, title: "Bản dịch: Màn trình diễn châu Âu" });
    expect(first?.blocks.every((block) => /^[^<]+$/.test(block.text))).toBe(true);
    expect(second).toEqual(first);
    // The publisher is fetched once: the extraction cache covers the re-read.
    // (The translation cache is part of the translation service, tested there.)
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("degrades to translation_unavailable when the translator is not configured", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    fetchServing({ [`https://publisher.example/story-${sequence}`]: htmlResponse(200, readablePage) });
    vi.mocked(translationService.translateArticle).mockRejectedValue(new TranslationError("unconfigured"));

    const article = await loadArticle("PL", story.articleKey);

    expect(article).toMatchObject({
      status: "translation_unavailable",
      translated: false,
      title: "A headline from the feed",
      blocks: [],
    });
  });

  it("extracts every block until the length cap, and flags the article as truncated", async () => {
    const story = item();
    vi.mocked(getNews).mockResolvedValue(newsOf([story]));
    const filler = "The midfield battle defined the shape of the whole evening and both benches kept freshening legs. ";
    const longBody = Array.from({ length: 200 }, (_, index) => paragraph(`${index}. ${filler}`)).join("");
    fetchServing({ [`https://publisher.example/story-${sequence}`]: htmlResponse(200, `<!doctype html><html><body><article>${longBody}</article></body></html>`) });

    const article = await loadArticle("PL", story.articleKey);

    expect(article?.truncated).toBe(true);
    const length = article?.blocks.reduce((sum, block) => sum + block.text.length, 0) ?? 0;
    expect(length).toBeLessThanOrEqual(EXTRACTION_MAX_CHARS);
    expect(length).toBeGreaterThan(EXTRACTION_MIN_CHARS);
  });
});
