// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { FeedError, fetchFeedText } from "./feed-client";

const FEED = "https://example.com/feed.xml";
const XML = '<?xml version="1.0"?><rss><channel><title>A feed</title></channel></rss>';

function okResponse(body: BodyInit | null, headers: Record<string, string> = {}): Response {
  return new Response(body, { status: 200, headers: { "content-type": "application/rss+xml; charset=UTF-8", ...headers } });
}

/** A body delivered in pieces, the way a server sends more than a buffer's worth. */
function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

/** A fetch stand-in that answers with each response in order. */
function stubFetch(...responses: (Response | Error)[]) {
  return vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) {
      throw new Error("stubFetch ran out of responses");
    }
    if (next instanceof Error) {
      throw next;
    }
    return next;
  });
}

async function failureOf(promise: Promise<string>): Promise<FeedError> {
  try {
    await promise;
  } catch (error) {
    return error as FeedError;
  }
  throw new Error("expected the request to fail");
}

const timedOut = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

describe("fetchFeedText", () => {
  it("returns the body, sent under the app's own name and outside any platform cache", async () => {
    const fetchImpl = stubFetch(okResponse(XML));
    await expect(fetchFeedText(FEED, { fetchImpl })).resolves.toBe(XML);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(FEED);
    // Not a browser in disguise: feeds that turn this away are dropped, not tricked.
    expect((init?.headers as Record<string, string>)["user-agent"]).toMatch(/^TranCauTamDiem\//);
    expect(JSON.stringify(init?.headers)).not.toMatch(/Mozilla|Chrome|Safari/);
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("reads a body that arrives in several pieces", async () => {
    const fetchImpl = stubFetch(okResponse(streamOf("<?xml", ' version="1.0"?>', "<rss></rss>")));
    await expect(fetchFeedText(FEED, { fetchImpl })).resolves.toBe('<?xml version="1.0"?><rss></rss>');
  });

  it("reports an error status as the feed server's failure", async () => {
    const error = await failureOf(fetchFeedText(FEED, { fetchImpl: stubFetch(new Response("gone", { status: 410 })) }));
    expect(error).toBeInstanceOf(FeedError);
    expect(error.kind).toBe("http");
    expect(error.message).toContain("410");
  });

  it("recognises an HTML page served with a 200 as a retired feed", async () => {
    const fetchImpl = stubFetch(okResponse("<!doctype html><html></html>", { "content-type": "text/html; charset=utf-8" }));
    const error = await failureOf(fetchFeedText(FEED, { fetchImpl }));
    expect(error.kind).toBe("invalid_content_type");
  });

  it("refuses a body that announces itself as too large without reading it", async () => {
    const fetchImpl = stubFetch(okResponse(streamOf("<rss></rss>"), { "content-length": String(64 * 1024 * 1024) }));
    const error = await failureOf(fetchFeedText(FEED, { fetchImpl, maxBytes: 1024 }));
    expect(error.kind).toBe("too_large");
  });

  it("stops reading a body that grows past the limit", async () => {
    const fetchImpl = stubFetch(okResponse(streamOf("aaaa", "bbbb", "cccc")));
    const error = await failureOf(fetchFeedText(FEED, { fetchImpl, maxBytes: 9 }));
    expect(error.kind).toBe("too_large");
  });

  it("tells a timeout from a server that cannot be reached", async () => {
    expect((await failureOf(fetchFeedText(FEED, { fetchImpl: stubFetch(timedOut()) }))).kind).toBe("timeout");
    expect((await failureOf(fetchFeedText(FEED, { fetchImpl: stubFetch(Object.assign(new Error("getaddrinfo ENOTFOUND"), { name: "Error" })) }))).kind).toBe(
      "network",
    );
  });

  it("honours the charset the server names, and manages without a content type at all", async () => {
    // `café` in ISO-8859-1: the last byte is 0xE9.
    const latin1 = new Response(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), { status: 200, headers: { "content-type": "text/xml; charset=iso-8859-1" } });
    await expect(fetchFeedText(FEED, { fetchImpl: stubFetch(latin1) })).resolves.toBe("café");

    const untyped = new Response("ké", { status: 200 });
    await expect(fetchFeedText(FEED, { fetchImpl: stubFetch(untyped) })).resolves.toBe("ké");
  });

  it("falls back to UTF-8 for a charset the runtime does not know", async () => {
    const odd = new Response("pé", { status: 200, headers: { "content-type": "text/xml; charset=no-such-charset" } });
    await expect(fetchFeedText(FEED, { fetchImpl: stubFetch(odd) })).resolves.toBe("pé");
  });

  it("keeps the cause of a failure for whoever reads the logs", async () => {
    const cause = new Error("socket hang up");
    const error = await failureOf(fetchFeedText(FEED, { fetchImpl: stubFetch(cause) }));
    expect(error.cause).toBe(cause);
  });
});
