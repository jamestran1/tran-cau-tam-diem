import { describe, expect, it, vi } from "vitest";
import { getSharedCache, getTranslationCache, TtlCache } from "./cache";
import { ProviderError } from "./football-data/client";

const TTL_MS = 1_000;

/** A hand-driven clock so TTL behaviour never depends on real time or timer mocks. */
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

describe("TtlCache", () => {
  it("coalesces N concurrent calls into exactly one upstream fetch", async () => {
    const cache = new TtlCache({ now: clock().now });
    const pending = deferred<{ version: number }>();
    const loader = vi.fn(() => pending.promise);

    const calls = Array.from({ length: 25 }, () => cache.get("key", TTL_MS, loader));
    expect(loader).toHaveBeenCalledTimes(1);

    pending.resolve({ version: 1 });
    const results = await Promise.all(calls);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(25);
    for (const result of results) {
      expect(result.data).toEqual({ version: 1 });
      expect(result.stale).toBe(false);
      expect(result.fetchedAt).toBe("2026-12-06T15:00:00.000Z");
    }
  });

  it("serves the cached value without touching the loader while it is fresh", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn(async () => ({ version: 1 }));

    await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS - 1);
    const cached = await cache.get("key", TTL_MS, loader);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(cached.data).toEqual({ version: 1 });
    expect(cached.stale).toBe(false);
  });

  it("refreshes through the loader once the TTL has passed", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader.mockResolvedValueOnce({ version: 1 }).mockResolvedValueOnce({ version: 2 });

    await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS);
    const refreshed = await cache.get("key", TTL_MS, loader);

    expect(loader).toHaveBeenCalledTimes(2);
    expect(refreshed.data).toEqual({ version: 2 });
    expect(refreshed.stale).toBe(false);
  });

  it("serves the stale payload when the refresh is rate limited (429)", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader
      .mockResolvedValueOnce({ version: 1 })
      .mockRejectedValueOnce(new ProviderError("rate_limited", { status: 429 }));

    const first = await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS + 1);
    const second = await cache.get("key", TTL_MS, loader);

    expect(loader).toHaveBeenCalledTimes(2);
    expect(second.data).toEqual({ version: 1 });
    expect(second.stale).toBe(true);
    expect(second.fetchedAt).toBe(first.fetchedAt);
  });

  it("serves the stale payload when the provider is unreachable", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader
      .mockResolvedValueOnce({ version: 1 })
      .mockRejectedValueOnce(new ProviderError("network"));

    await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS + 1);
    const second = await cache.get("key", TTL_MS, loader);

    expect(second.data).toEqual({ version: 1 });
    expect(second.stale).toBe(true);
  });

  it("waits for the in-flight refresh instead of starting a second one", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const pending = deferred<{ version: number }>();
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader.mockResolvedValueOnce({ version: 1 }).mockImplementationOnce(() => pending.promise);

    await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS + 1);

    const waiting = [cache.get("key", TTL_MS, loader), cache.get("key", TTL_MS, loader)];
    expect(loader).toHaveBeenCalledTimes(2);
    pending.resolve({ version: 2 });

    const results = await Promise.all(waiting);
    expect(results.map((result) => result.data.version)).toEqual([2, 2]);
    expect(results.every((result) => !result.stale)).toBe(true);
  });

  it("rejects every caller when the very first load fails, and asks again only after the retry cooldown", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader.mockRejectedValueOnce(new ProviderError("http", { status: 500 })).mockResolvedValueOnce({ version: 1 });

    const settled = await Promise.allSettled([cache.get("key", TTL_MS, loader), cache.get("key", TTL_MS, loader)]);

    expect(settled).toHaveLength(2);
    for (const outcome of settled) {
      expect(outcome.status).toBe("rejected");
    }
    expect(loader).toHaveBeenCalledTimes(1);

    // Requests that keep arriving during the outage, e.g. every open tab polling, must not each reach the provider.
    time.advance(9_999);
    const duringOutage = await Promise.allSettled([cache.get("key", TTL_MS, loader), cache.get("key", TTL_MS, loader)]);
    expect(duringOutage.map((outcome) => outcome.status)).toEqual(["rejected", "rejected"]);
    expect(loader).toHaveBeenCalledTimes(1);

    time.advance(1);
    const recovered = await cache.get("key", TTL_MS, loader);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(recovered.data).toEqual({ version: 1 });
    expect(recovered.stale).toBe(false);
  });

  it("holds back upstream attempts for the retry cooldown after a failed refresh", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now, retryCooldownMs: 10_000 });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader
      .mockResolvedValueOnce({ version: 1 })
      .mockRejectedValueOnce(new ProviderError("rate_limited", { status: 429 }))
      .mockResolvedValueOnce({ version: 2 });

    await cache.get("key", TTL_MS, loader);
    time.advance(TTL_MS + 1);
    await cache.get("key", TTL_MS, loader);
    time.advance(9_999);
    const cooling = await cache.get("key", TTL_MS, loader);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(cooling.data).toEqual({ version: 1 });
    expect(cooling.stale).toBe(true);

    time.advance(1);
    const recovered = await cache.get("key", TTL_MS, loader);
    expect(loader).toHaveBeenCalledTimes(3);
    expect(recovered.data).toEqual({ version: 2 });
    expect(recovered.stale).toBe(false);
  });

  it("lets the TTL depend on the loaded value", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn(async () => ({ live: false }));
    const ttl = (data: { live: boolean }) => (data.live ? 45_000 : 300_000);

    await cache.get("key", ttl, loader);
    time.advance(45_000);
    await cache.get("key", ttl, loader);
    expect(loader).toHaveBeenCalledTimes(1);

    time.advance(300_000 - 45_000);
    loader.mockResolvedValue({ live: true });
    await cache.get("key", ttl, loader);
    expect(loader).toHaveBeenCalledTimes(2);

    time.advance(45_000);
    await cache.get("key", ttl, loader);
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it("hands out frozen data shared by every caller", async () => {
    const cache = new TtlCache({ now: clock().now });
    const first = await cache.get("key", TTL_MS, async () => ({ nested: { list: [1, 2] } }));
    const second = await cache.get("key", TTL_MS, async () => ({ nested: { list: [] } }));

    expect(second.data).toBe(first.data);
    expect(Object.isFrozen(first.data.nested.list)).toBe(true);
    expect(() => {
      (first.data as { nested: { list: number[] } }).nested.list.push(3);
    }).toThrow();
  });

  it("lets the caller reconcile a refresh with the value it replaces", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ stage: string }>>();
    loader.mockResolvedValueOnce({ stage: "FINISHED" }).mockResolvedValueOnce({ stage: "TIMED" });
    // A source that sometimes answers with an older state: keep whichever is further along.
    const stageRank = { TIMED: 0, FINISHED: 1 } as const;
    const reconcile = (previous: { stage: string } | undefined, next: { stage: string }) =>
      previous && stageRank[previous.stage as keyof typeof stageRank] > stageRank[next.stage as keyof typeof stageRank]
        ? previous
        : next;

    await cache.get("key", TTL_MS, loader, { reconcile });
    time.advance(TTL_MS + 1);
    const refreshed = await cache.get("key", TTL_MS, loader, { reconcile });

    expect(loader).toHaveBeenCalledTimes(2);
    expect(refreshed.data).toEqual({ stage: "FINISHED" });
    expect(refreshed.stale).toBe(false);
  });

  it("asks once more when the first answer is rejected, e.g. an older copy than the one held", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    // A source whose cache nodes disagree: the first refresh answers with a copy that is a day old.
    loader
      .mockResolvedValueOnce({ version: 3 })
      .mockResolvedValueOnce({ version: 1 })
      .mockResolvedValueOnce({ version: 4 });
    const retryIf = (loaded: { version: number }, previous?: { version: number }) => (previous?.version ?? 0) > loaded.version;

    await cache.get("key", TTL_MS, loader, { retryIf });
    expect(loader).toHaveBeenCalledTimes(1);

    time.advance(TTL_MS + 1);
    const refreshed = await cache.get("key", TTL_MS, loader, { retryIf });

    expect(loader).toHaveBeenCalledTimes(3);
    expect(refreshed.data).toEqual({ version: 4 });
  });

  it("keeps the first answer when the second attempt fails", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now });
    const loader = vi.fn<() => Promise<{ version: number }>>();
    loader
      .mockResolvedValueOnce({ version: 3 })
      .mockResolvedValueOnce({ version: 1 })
      .mockRejectedValueOnce(new ProviderError("rate_limited"));
    const retryIf = (loaded: { version: number }, previous?: { version: number }) => (previous?.version ?? 0) > loaded.version;

    await cache.get("key", TTL_MS, loader, { retryIf });
    time.advance(TTL_MS + 1);
    const refreshed = await cache.get("key", TTL_MS, loader, { retryIf });

    expect(loader).toHaveBeenCalledTimes(3);
    expect(refreshed.data).toEqual({ version: 1 });
    expect(refreshed.stale).toBe(false);
  });

  it("sweeps expired entries once the map grows past its limit", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now, maxEntries: 3 });

    await Promise.all([
      cache.get("a", TTL_MS, async () => 1),
      cache.get("b", TTL_MS, async () => 2),
      cache.get("c", TTL_MS, async () => 3),
    ]);
    expect(cache.size).toBe(3);

    time.advance(TTL_MS + 1);
    await cache.get("d", TTL_MS, async () => 4);

    expect(cache.size).toBe(1);
  });
});

describe("getTranslationCache", () => {
  it("is isolated from the shared cache: neither cache holds the other's keys", async () => {
    const translation = getTranslationCache();
    const shared = getSharedCache();
    const translationSize = translation.size;
    const sharedSize = shared.size;

    await translation.get("tr:meta:item-1", 60_000, async () => "bản dịch");
    await shared.get("season:cache-test", 60_000, async () => ({ season: 1 }));

    expect((await translation.get("tr:meta:item-1", 60_000, async () => "other")).data).toBe("bản dịch");
    expect((await shared.get("season:cache-test", 60_000, async () => "other")).data).not.toBe("bản dịch");
    // Each cache grew by exactly its own entry.
    expect(translation.size).toBe(translationSize + 1);
    expect(shared.size).toBe(sharedSize + 1);
  });

  it("gives every caller the same instance, distinct from the provider cache", () => {
    expect(getTranslationCache()).toBe(getTranslationCache());
    expect(getTranslationCache()).not.toBe(getSharedCache());
  });

  it("sweeps expired entries once full, like the provider cache does", async () => {
    const time = clock();
    const cache = new TtlCache({ now: time.now, maxEntries: 4 });

    for (const [index, key] of ["a", "b", "c", "d"].entries()) {
      await cache.get(key, TTL_MS, async () => index);
    }
    expect(cache.size).toBe(4);

    // Past their TTL, one more read sweeps the idle entries to make room.
    time.advance(TTL_MS + 1);
    await cache.get("e", TTL_MS, async () => 5);

    expect(cache.size).toBeLessThan(5);
  });
});
