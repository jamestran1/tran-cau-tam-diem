/**
 * The LLM translation client: one `POST /chat/completions` against an
 * OpenAI-compatible endpoint, native `fetch`, no SDK.
 *
 * Server-only: the API key travels from the environment into a request header
 * and nowhere else — never into a log, an error message, or the browser.
 */
import "server-only";

import { getTranslationApiKey, getTranslationBaseUrl, getTranslationModel } from "../env";

export type TranslationErrorKind = "unconfigured" | "timeout" | "rate_limited" | "http" | "invalid_response";

/** A failed or impossible translation request. Never carries the API key. */
export class TranslationError extends Error {
  readonly kind: TranslationErrorKind;
  /** HTTP status when the provider answered. */
  readonly status: number | null;

  constructor(kind: TranslationErrorKind, options: { status?: number | null; message?: string; cause?: unknown } = {}) {
    super(options.message ?? defaultMessage(kind), { cause: options.cause });
    this.name = "TranslationError";
    this.kind = kind;
    this.status = options.status ?? null;
  }
}

function defaultMessage(kind: TranslationErrorKind): string {
  switch (kind) {
    case "unconfigured":
      return "Translation API key is not configured";
    case "timeout":
      return "Translation request timed out";
    case "rate_limited":
      return "Translation provider rate limit reached";
    case "http":
      return "Translation provider responded with an error";
    case "invalid_response":
      return "Translation provider returned a body that could not be parsed";
  }
}

export interface TranslationClientConfig {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Overridable for tests; reads the environment lazily by default. */
  getApiKey?: () => string | null;
  getBaseUrl?: () => string;
  getModel?: () => string;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export interface TranslationClient {
  /**
   * One chat completion, answered with the model's parsed JSON content. The
   * provider is asked for a strict JSON object, and anything it returns that
   * is not parseable JSON is an `invalid_response` error.
   */
  chatJson(messages: readonly ChatMessage[], timeoutMs: number): Promise<unknown>;
}

const DEFAULT_TIMEOUT_MS = 12_000;

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

export function createTranslationClient(config: TranslationClientConfig = {}): TranslationClient {
  const fetchImpl = config.fetchImpl ?? fetch;
  const defaultTimeout = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const getApiKey = config.getApiKey ?? getTranslationApiKey;
  const getBaseUrl = config.getBaseUrl ?? getTranslationBaseUrl;
  const getModel = config.getModel ?? getTranslationModel;

  return {
    async chatJson(messages, timeoutMs = defaultTimeout) {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new TranslationError("unconfigured");
      }
      let response: Response;
      try {
        response = await fetchImpl(`${getBaseUrl()}/chat/completions`, {
          method: "POST",
          // The token travels in a header only; it must never appear in a URL, log or error.
          headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({
            model: getModel(),
            messages,
            // Answers come back as one JSON object, which the caller validates.
            response_format: { type: "json_object" },
            temperature: 0.2,
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw new TranslationError(isTimeout(error) ? "timeout" : "http", { cause: error });
      }

      if (response.status === 429) {
        throw new TranslationError("rate_limited", { status: 429 });
      }
      if (!response.ok) {
        throw new TranslationError("http", { status: response.status });
      }

      let body: { choices?: Array<{ message?: { content?: string } }> };
      try {
        body = (await response.json()) as typeof body;
      } catch (error) {
        throw new TranslationError("invalid_response", { cause: error });
      }
      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== "string") {
        throw new TranslationError("invalid_response", { message: "Translation provider returned no message content" });
      }
      try {
        return JSON.parse(content) as unknown;
      } catch (error) {
        throw new TranslationError("invalid_response", { cause: error });
      }
    },
  };
}

/** The app's translation client, wired to the server environment. */
export const translationClient: TranslationClient = createTranslationClient();
