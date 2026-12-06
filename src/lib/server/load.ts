import "server-only";

import type { Cached } from "./cache";
import { MissingApiKeyError } from "./env";

export type LoadFailure = "config" | "unavailable";

/**
 * The outcome of a data load, as a value. Provider failures are expected in
 * normal operation, so they are returned rather than thrown and the UI renders
 * a degraded state for them.
 */
export type LoadResult<T> =
  | { ok: true; data: T; fetchedAt: string; stale: boolean }
  | { ok: false; reason: LoadFailure };

function failureReason(error: unknown): LoadFailure {
  return error instanceof MissingApiKeyError ? "config" : "unavailable";
}

export async function load<T>(promise: Promise<Cached<T>>): Promise<LoadResult<T>> {
  try {
    const { data, fetchedAt, stale } = await promise;
    return { ok: true, data, fetchedAt, stale };
  } catch (error) {
    if (!(error instanceof MissingApiKeyError)) {
      // The provider errors never contain the token, so they are safe to log.
      console.error("[provider] load failed:", error);
    }
    return { ok: false, reason: failureReason(error) };
  }
}
