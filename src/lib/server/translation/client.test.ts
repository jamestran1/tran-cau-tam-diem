// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createTranslationClient, TranslationError } from "./client";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

const MESSAGES = [
  { role: "system" as const, content: "hệ thống" },
  { role: "user" as const, content: "dịch giúp" },
];

describe("createTranslationClient", () => {
  it("posts one OpenAI-compatible chat completion with the key in the header only", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, { choices: [{ message: { role: "assistant", content: '{"answer":42}' } }] }),
    );
    const client = createTranslationClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getApiKey: () => "sekrit",
      getBaseUrl: () => "https://llm.example/v1",
      getModel: () => "test-model",
    });

    const answer = await client.chatJson(MESSAGES, 5_000);

    expect(answer).toEqual({ answer: 42 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.example/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sekrit");
    expect(url).not.toContain("sekrit");
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body.model).toBe("test-model");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(Array.isArray(body.messages)).toBe(true);
  });

  it("reports a rate limit as a rate_limited error", async () => {
    const client = createTranslationClient({
      fetchImpl: (async () => jsonResponse(429, { error: "quota" })) as unknown as typeof fetch,
      getApiKey: () => "sekrit",
    });

    await expect(client.chatJson(MESSAGES, 5_000)).rejects.toMatchObject({ kind: "rate_limited", status: 429 });
  });

  it("reports other HTTP failures without echoing the key", async () => {
    const client = createTranslationClient({
      fetchImpl: (async () => jsonResponse(502, "bad gateway")) as unknown as typeof fetch,
      getApiKey: () => "sekrit-value",
    });

    let thrown: unknown = null;
    try {
      await client.chatJson(MESSAGES, 5_000);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(TranslationError);
    expect((thrown as TranslationError).message).not.toContain("sekrit-value");
  });

  it("reports an unparseable model answer as invalid_response", async () => {
    const client = createTranslationClient({
      fetchImpl: (async () => jsonResponse(200, { choices: [{ message: { content: "chao ban toi khong phai json" } }] })) as unknown as typeof fetch,
      getApiKey: () => "sekrit",
    });

    await expect(client.chatJson(MESSAGES, 5_000)).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("reports a provider that never answers as a timeout", async () => {
    const client = createTranslationClient({
      fetchImpl: (async () => {
        const error = new Error("The operation was aborted");
        error.name = "TimeoutError";
        throw error;
      }) as unknown as typeof fetch,
      getApiKey: () => "sekrit",
    });

    await expect(client.chatJson(MESSAGES, 5_000)).rejects.toMatchObject({ kind: "timeout" });
  });

  it("throws before any request when the key is missing", async () => {
    const fetchImpl = vi.fn();
    const client = createTranslationClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getApiKey: () => null,
    });

    await expect(client.chatJson(MESSAGES, 5_000)).rejects.toMatchObject({ kind: "unconfigured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
