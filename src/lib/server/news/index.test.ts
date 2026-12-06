// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { TtlCache } from "../cache";
import { type FeedLoader, NEWS_TTL_MS, createNewsService } from "./index";
import type { RawFeedItem } from "./feed-parser";
import { newsSourcesFor } from "./sources";

afterEach(() => {
  vi.restoreAllMocks();
});

/** A hand-driven clock so cache behaviour never depends on real time or timer mocks. */
function clock(startMs = Date.parse("2026-12-06T15:00:00Z")) {
  let now = startMs;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** What a source answers instead of its normal two articles: fixed items, a failure, or a function called per read. */
type Behaviour = RawFeedItem[] | Error | ((sourceId: string, nowMs: number) => Promise<RawFeedItem[]> | RawFeedItem[]);

const PL_SOURCES = newsSourcesFor("PL").map((source) => source.id);
const ARSENAL = 57;

function article(sourceId: string, slug: string, minutesAgo: number, nowMs: number, title = `Arsenal article ${slug} from ${sourceId}`): RawFeedItem {
  return { title, link: `https://${sourceId}.example/${slug}`, publishedAt: new Date(nowMs - minutesAgo * 60_000).toISOString(), summary: null, categories: [], guid: null };
}

/** Two fresh Arsenal articles from a source. */
const twoArticles = (sourceId: string, nowMs: number): RawFeedItem[] => [article(sourceId, "1", 1, nowMs), article(sourceId, "2", 2, nowMs)];

function setup(behaviour: Record<string, Behaviour> = {}) {
  const time = clock();
  const cache = new TtlCache({ now: time.now });
  const loadFeed = vi.fn<FeedLoader>(async (source) => {
    const next = behaviour[source.id] ?? twoArticles;
    if (next instanceof Error) {
      throw next;
    }
    return typeof next === "function" ? next(source.id, time.now()) : next;
  });
  const service = createNewsService({ cache, loadFeed });
  return { service, loadFeed, time };
}

const quietConsole = () => vi.spyOn(console, "warn").mockImplementation(() => {});

describe("createNewsService", () => {
  it("reads each of the league's sources once and merges their articles in the sources' order", async () => {
    const { service, loadFeed } = setup();
    const warn = quietConsole();

    const news = await service.getNews("PL");

    expect(loadFeed.mock.calls.map(([source]) => source.id)).toEqual(PL_SOURCES);
    expect(news.data.items).toHaveLength(PL_SOURCES.length * 2);
    // A source's articles stay together, newest first.
    expect(news.data.items.slice(0, 2).map((item) => item.link)).toEqual([
      `https://${PL_SOURCES[0]}.example/1`,
      `https://${PL_SOURCES[0]}.example/2`,
    ]);
    expect(news.data.items.every((item) => item.clubIds.includes(ARSENAL))).toBe(true);
    expect(news.data.sources.map((source) => [source.id, source.state, source.itemCount])).toEqual(PL_SOURCES.map((id) => [id, "ok", 2]));
    expect(news).toMatchObject({ stale: false, fetchedAt: "2026-12-06T15:00:00.000Z" });
    expect(warn).not.toHaveBeenCalled();
  });

  it("reads a feed again once its fifteen minutes are over, and not before", async () => {
    const { service, loadFeed, time } = setup();
    await service.getNews("PL");

    time.advance(NEWS_TTL_MS - 1_000);
    await service.getNews("PL");
    expect(loadFeed).toHaveBeenCalledTimes(PL_SOURCES.length);

    time.advance(2_000);
    const again = await service.getNews("PL");
    expect(loadFeed).toHaveBeenCalledTimes(PL_SOURCES.length * 2);
    expect(again.fetchedAt).toBe(new Date(time.now()).toISOString());
  });

  it("asks each source once however many pages arrive at once", async () => {
    const pending = new Map<string, ReturnType<typeof deferred<RawFeedItem[]>>>();
    const slow: Record<string, Behaviour> = Object.fromEntries(
      PL_SOURCES.map((id) => [
        id,
        // Every read of the source waits on the same promise, which the test settles by hand.
        () => {
          let task = pending.get(id);
          if (!task) {
            task = deferred<RawFeedItem[]>();
            pending.set(id, task);
          }
          return task.promise;
        },
      ]),
    );
    const { service, loadFeed, time } = setup(slow);

    const pages = Array.from({ length: 20 }, () => service.getNews("PL"));
    expect(loadFeed).toHaveBeenCalledTimes(PL_SOURCES.length);

    for (const [id, task] of pending) {
      task.resolve(twoArticles(id, time.now()));
    }
    const results = await Promise.all(pages);
    expect(results.every((news) => news.data.items.length === PL_SOURCES.length * 2)).toBe(true);
  });

  it("keeps a general-interest feed to the league, and leaves a league's own feed alone", async () => {
    const vLeague = (sourceId: string): RawFeedItem[] => [
      article(sourceId, "off-topic", 10, Date.parse("2026-12-06T15:00:00Z"), `CLB Hà Nội thắng Hải Phòng 2-0 ở vòng 10 V.League (${sourceId})`),
    ];
    const { service } = setup(Object.fromEntries(PL_SOURCES.map((id) => [id, vLeague(id)])));
    const news = await service.getNews("PL");

    // An article that names neither the league nor a club survives only from a feed devoted to the league.
    const expected = newsSourcesFor("PL").map((source) => (source.filter === "all" ? 1 : 0));
    expect(news.data.sources.map((source) => source.itemCount)).toEqual(expected);
    expect(news.data.items).toHaveLength(expected.reduce<number>((sum, count) => sum + count, 0));
  });

  it("serves the other outlets when one is down, and flags the news as possibly incomplete", async () => {
    const [first, second] = PL_SOURCES;
    const { service, loadFeed } = setup({ [second]: new Error("Feed server responded with an error (503)") });
    const warn = quietConsole();

    const news = await service.getNews("PL");

    expect(news.data.items).toHaveLength((PL_SOURCES.length - 1) * 2);
    expect(news.data.sources.find((source) => source.id === second)).toEqual({
      id: second,
      name: newsSourcesFor("PL").find((source) => source.id === second)?.name,
      state: "failed",
      fetchedAt: null,
      itemCount: 0,
      error: "Feed server responded with an error (503)",
    });
    expect(news.stale).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0].join(" ")).toContain(`[news] ${second} unavailable:`);

    // A fresh entry is served from the cache, so the failed outlet is not asked again right away either.
    await service.getNews("PL");
    expect(loadFeed.mock.calls.filter(([source]) => source.id === second)).toHaveLength(1);
    expect(loadFeed.mock.calls.filter(([source]) => source.id === first)).toHaveLength(1);
  });

  it("does not hammer an outlet that is down: one attempt per cooldown window", async () => {
    const [first] = PL_SOURCES;
    const { service, loadFeed, time } = setup({ [first]: new Error("down") });
    quietConsole();
    const attempts = () => loadFeed.mock.calls.filter(([source]) => source.id === first).length;

    await service.getNews("PL");
    await service.getNews("PL");
    expect(attempts()).toBe(1);

    time.advance(10_000);
    await service.getNews("PL");
    expect(attempts()).toBe(2);
  });

  it("keeps serving the last good copy of a feed, flagged stale, when a refresh fails", async () => {
    const [first] = PL_SOURCES;
    let failing = false;
    const { service, time } = setup({
      [first]: (sourceId, nowMs) => {
        if (failing) {
          throw new Error("Feed server could not be reached");
        }
        return twoArticles(sourceId, nowMs);
      },
    });
    quietConsole();

    const before = await service.getNews("PL");
    expect(before.stale).toBe(false);

    failing = true;
    time.advance(NEWS_TTL_MS + 1_000);
    const after = await service.getNews("PL");

    expect(after.data.items.map((item) => item.id)).toEqual(before.data.items.map((item) => item.id));
    expect(after.stale).toBe(true);
    expect(after.data.sources.find((source) => source.id === first)).toMatchObject({ state: "stale", itemCount: 2, fetchedAt: "2026-12-06T15:00:00.000Z" });
  });

  it("gives up only when every outlet is down, and leaves nothing cached behind", async () => {
    const { service, loadFeed } = setup(Object.fromEntries(PL_SOURCES.map((id) => [id, new Error(`${id} is down`)])));
    const warn = quietConsole();

    await expect(service.getNews("PL")).rejects.toThrow("is down");
    expect(warn).toHaveBeenCalledTimes(PL_SOURCES.length);
    expect(loadFeed).toHaveBeenCalledTimes(PL_SOURCES.length);
  });

  it("drops an article a feed repeats", async () => {
    const [first] = PL_SOURCES;
    const repeated: RawFeedItem[] = [
      { title: "Arsenal news", link: "https://repeat.example/1", publishedAt: "2026-12-06T14:30:00Z", summary: null, categories: [], guid: "same-guid" },
      { title: "Arsenal news again", link: "https://repeat.example/1", publishedAt: "2026-12-06T14:00:00Z", summary: null, categories: [], guid: "same-guid" },
    ];
    const { service } = setup({ [first]: repeated });
    const news = await service.getNews("PL");

    expect(news.data.sources[0].itemCount).toBe(1);
    expect(news.data.items.filter((item) => item.source.id === first).map((item) => item.title)).toEqual(["Arsenal news"]);
  });
});
