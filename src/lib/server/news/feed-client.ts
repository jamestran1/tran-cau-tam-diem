/**
 * Fetching a feed body. Kept apart from parsing so that the failure modes
 * that matter with someone else's server — too slow, too big, down — can be
 * tested without a network.
 */

export type FeedErrorKind = "http" | "network" | "timeout" | "too_large" | "invalid_content_type";

/** A feed that could not be fetched. Carries no secrets: feed addresses are public. */
export class FeedError extends Error {
  readonly kind: FeedErrorKind;

  constructor(kind: FeedErrorKind, detail?: string | number, options: { cause?: unknown } = {}) {
    super(detail === undefined ? defaultMessage(kind) : `${defaultMessage(kind)} (${detail})`, { cause: options.cause });
    this.name = "FeedError";
    this.kind = kind;
  }
}

function defaultMessage(kind: FeedErrorKind): string {
  switch (kind) {
    case "http":
      return "Feed server answered with an error";
    case "network":
      return "Feed server could not be reached";
    case "timeout":
      return "Feed request timed out";
    case "too_large":
      return "Feed body exceeded the size limit";
    case "invalid_content_type":
      return "Feed server did not answer with a feed";
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;
/** The largest feed in use is about 400 KB of XML; this leaves room for growth and nothing for abuse. */
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The app's own name, sent as itself. Feeds that turn away anything but a
 * browser are dropped from the source list rather than tricked.
 */
const USER_AGENT = "TranCauTamDiem/1.0 (+https://github.com/jamestran1/tran-cau-tam-diem; news feed reader)";

export interface FetchFeedOptions {
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

function charsetOf(contentType: string | null): string {
  const match = /charset=([\w-]+)/i.exec(contentType ?? "");
  return match ? match[1] : "utf-8";
}

/** Reads the body up to `maxBytes`, giving up on the rest. */
async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    return new TextEncoder().encode(await response.text());
  }
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      throw new FeedError("too_large", maxBytes);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function decodeBody(bytes: Uint8Array, contentType: string | null): string {
  try {
    return new TextDecoder(charsetOf(contentType)).decode(bytes);
  } catch {
    // A charset the runtime does not know: read it as UTF-8 and let the parser judge.
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/** Downloads a feed's XML. Everything that can go wrong is reported as a `FeedError` with a kind. */
export async function fetchFeedText(url: string, options: FetchFeedOptions = {}): Promise<string> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5" },
      // The app keeps its own cache; the platform's must not add a second, hidden one.
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new FeedError(isTimeout(error) ? "timeout" : "network", undefined, { cause: error });
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new FeedError("http", response.status);
  }
  const contentType = response.headers.get("content-type");
  // An HTML page with a 200 is how publishers usually break a feed.
  if (contentType && /^text\/html\b/i.test(contentType)) {
    await response.body?.cancel();
    throw new FeedError("invalid_content_type", contentType);
  }

  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel();
    throw new FeedError("too_large", maxBytes);
  }

  try {
    return decodeBody(await readBounded(response, maxBytes), contentType);
  } catch (error) {
    if (error instanceof FeedError) {
      throw error;
    }
    throw new FeedError(isTimeout(error) ? "timeout" : "network", undefined, { cause: error });
  }
}
