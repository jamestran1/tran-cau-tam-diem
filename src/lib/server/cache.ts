/**
 * In-memory TTL cache with single-flight coalescing and stale-on-error.
 *
 * Lives in the server tier only (module state is per server instance). Values
 * returned from here are shared between requests and therefore deep-frozen:
 * treat them as read-only.
 */

export interface Cached<T> {
  data: T;
  /** ISO-8601 instant of the last successful load. */
  fetchedAt: string;
  /** True when the data is older than its TTL, or the latest refresh failed. */
  stale: boolean;
}

/** A TTL in milliseconds, or a function of the loaded value (e.g. shorter while a match is live). */
export type TtlResolver<T> = number | ((data: T, fetchedAtMs: number) => number);

interface Entry<T> {
  data: T | undefined;
  hasData: boolean;
  fetchedAtMs: number;
  expiresAtMs: number;
  /** The refresh attempt currently running, shared by every caller that arrives meanwhile. */
  inflight: Promise<Cached<T>> | null;
  failedAtMs: number | null;
  /** Why the last load failed, while there is no data to serve instead. */
  failure: unknown;
}

export interface TtlCacheOptions {
  now?: () => number;
  /** After a failed refresh, the next upstream attempt waits this long. Stale data is served meanwhile. */
  retryCooldownMs?: number;
  /** Expired, idle entries are swept once the map grows past this many keys. */
  maxEntries?: number;
}

const DEFAULT_RETRY_COOLDOWN_MS = 10_000;
const DEFAULT_MAX_ENTRIES = 512;

// Module state resets on every hot reload in development, which would throw
// away a warm cache and burn provider quota after each edit. Parking the
// shared instance on globalThis keeps it alive across reloads in one process.
const CACHE_SLOT = Symbol.for("tran-cau-tam-diem.ttl-cache");
type CacheSlot = { [CACHE_SLOT]?: TtlCache };

function resolveTtlMs<T>(ttl: TtlResolver<T>, data: T, fetchedAtMs: number): number {
  const ms = typeof ttl === "function" ? ttl(data, fetchedAtMs) : ttl;
  return Number.isFinite(ms) && ms > 0 ? ms : Number.MAX_SAFE_INTEGER;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

function emptyEntry<T>(): Entry<T> {
  return { data: undefined, hasData: false, fetchedAtMs: 0, expiresAtMs: 0, inflight: null, failedAtMs: null, failure: null };
}

function result<T>(entry: Entry<T>, nowMs: number): Cached<T> {
  return {
    data: entry.data as T,
    fetchedAt: new Date(entry.fetchedAtMs).toISOString(),
    stale: nowMs >= entry.expiresAtMs,
  };
}

export interface CacheGetOptions<T> {
  /**
   * Merges a freshly loaded value with the value it is about to replace.
   * For sources that answer inconsistently, this keeps a refresh from
   * moving the data backwards.
   */
  reconcile?: (previous: T | undefined, next: T) => T;
  /**
   * Rejects a freshly loaded value, e.g. because the source served an older
   * copy than the one already held. The loader then runs once more; the second
   * answer is used unless it fails, in which case the first one is kept.
   */
  retryIf?: (loaded: T, previous: T | undefined) => boolean;
}

export class TtlCache {
  private readonly entries = new Map<string, Entry<unknown>>();
  private readonly now: () => number;
  private readonly retryCooldownMs: number;
  private readonly maxEntries: number;

  constructor(options: TtlCacheOptions = {}) {
    this.now = options.now ?? Date.now;
    this.retryCooldownMs = options.retryCooldownMs ?? DEFAULT_RETRY_COOLDOWN_MS;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  }

  /**
   * Returns the cached value for `key`, loading it through `loader` when needed.
   *
   * - Fresh entry: returned without calling `loader`.
   * - Missing or expired entry: `loader` runs once, however many callers arrive
   *   while it is running; they all receive the same result.
   * - Expired entry whose refresh fails: the previous value is returned with
   *   `stale: true` instead of the error being surfaced.
   * - Missing entry whose load fails: the error is rethrown to every caller,
   *   and the source is not asked again until the retry cooldown has passed,
   *   so an outage costs one attempt per cooldown window, not one per request.
   */
  get<T>(key: string, ttl: TtlResolver<T>, loader: () => Promise<T>, options: CacheGetOptions<T> = {}): Promise<Cached<T>> {
    const nowMs = this.now();
    const existing = this.entries.get(key) as Entry<T> | undefined;

    if (existing?.inflight) {
      return existing.inflight;
    }
    if (
      existing &&
      !existing.hasData &&
      existing.failedAtMs !== null &&
      nowMs - existing.failedAtMs < this.retryCooldownMs
    ) {
      return Promise.reject(existing.failure);
    }
    if (existing?.hasData) {
      const coolingDown =
        existing.failedAtMs !== null && nowMs - existing.failedAtMs < this.retryCooldownMs;
      if (nowMs < existing.expiresAtMs || coolingDown) {
        return Promise.resolve(result(existing, nowMs));
      }
    }

    this.sweep(nowMs);
    const entry = existing ?? emptyEntry<T>();
    const attempt = this.attempt(key, entry, ttl, loader, options.reconcile, options.retryIf);
    entry.inflight = attempt;
    this.entries.set(key, entry);
    return attempt;
  }

  /** Number of tracked keys. Exposed for tests and diagnostics. */
  get size(): number {
    return this.entries.size;
  }

  /**
   * The cached value for `key`, or null when there is none worth serving —
   * read-only: never loads, never starts a refresh, never records a failure.
   */
  peek<T>(key: string): Cached<T> | null {
    const entry = this.entries.get(key) as Entry<T> | undefined;
    if (!entry?.hasData) {
      return null;
    }
    const nowMs = this.now();
    return nowMs < entry.expiresAtMs ? result(entry, nowMs) : null;
  }

  private async attempt<T>(
    key: string,
    entry: Entry<T>,
    ttl: TtlResolver<T>,
    loader: () => Promise<T>,
    reconcile: CacheGetOptions<T>["reconcile"],
    retryIf: CacheGetOptions<T>["retryIf"],
  ): Promise<Cached<T>> {
    try {
      const loaded = await this.accepted(await loader(), entry, loader, retryIf);
      const data = reconcile && entry.hasData ? reconcile(entry.data, loaded) : loaded;
      const fetchedAtMs = this.now();
      entry.data = deepFreeze(data);
      entry.hasData = true;
      entry.fetchedAtMs = fetchedAtMs;
      entry.expiresAtMs = fetchedAtMs + resolveTtlMs(ttl, data, fetchedAtMs);
      entry.failedAtMs = null;
      return result(entry, fetchedAtMs);
    } catch (error) {
      entry.failedAtMs = this.now();
      entry.inflight = null;
      if (!entry.hasData) {
        // Nothing to fall back on: answer with this failure until the retry cooldown has passed.
        entry.failure = error;
        throw error;
      }
      // A previous value exists: keep serving it, flagged stale, instead of surfacing the outage.
      return result(entry, this.now());
    } finally {
      entry.inflight = null;
    }
  }

  /** Asks once more when the first answer is rejected. A failed second attempt keeps the first answer. */
  private async accepted<T>(
    first: T,
    entry: Entry<T>,
    loader: () => Promise<T>,
    retryIf: CacheGetOptions<T>["retryIf"],
  ): Promise<T> {
    if (!retryIf || !retryIf(first, entry.hasData ? entry.data : undefined)) {
      return first;
    }
    try {
      return await loader();
    } catch {
      return first;
    }
  }

  private sweep(nowMs: number): void {
    if (this.entries.size < this.maxEntries) {
      return;
    }
    for (const [key, entry] of this.entries) {
      if (entry.inflight === null && (!entry.hasData || nowMs >= entry.expiresAtMs)) {
        this.entries.delete(key);
      }
    }
  }
}

/** Process-wide cache shared by every caller of the provider layer. */
export function getSharedCache(): TtlCache {
  const slot = globalThis as CacheSlot;
  slot[CACHE_SLOT] ??= new TtlCache();
  return slot[CACHE_SLOT];
}

// A separate slot from the provider cache, so translated news can never evict
// a football-data entry (and the other way around).
const TRANSLATION_CACHE_SLOT = Symbol.for("tran-cau-tam-diem.translation-cache");
type TranslationCacheSlot = { [TRANSLATION_CACHE_SLOT]?: TtlCache };

/** Translations live longer and pile up per article, so they get more room of their own. */
const TRANSLATION_MAX_ENTRIES = 1024;

/**
 * Process-wide cache for LLM translation outputs: feed headlines, summaries,
 * and full articles. Separate from {@link getSharedCache} so neither cache's
 * traffic can evict the other's entries.
 */
export function getTranslationCache(): TtlCache {
  const slot = globalThis as TranslationCacheSlot;
  slot[TRANSLATION_CACHE_SLOT] ??= new TtlCache({ maxEntries: TRANSLATION_MAX_ENTRIES });
  return slot[TRANSLATION_CACHE_SLOT];
}
