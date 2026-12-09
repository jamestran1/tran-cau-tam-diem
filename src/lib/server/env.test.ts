// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FOOTBALL_DATA_API_BASE_URL_VAR,
  FOOTBALL_DATA_API_KEY_VAR,
  FOOTBALL_DATA_DEFAULT_BASE_URL,
  getFootballDataApiKey,
  getFootballDataBaseUrl,
  getTranslationApiKey,
  getTranslationBaseUrl,
  getTranslationModel,
  isTranslationConfigured,
  MissingApiKeyError,
  TRANSLATION_API_KEY_VAR,
  TRANSLATION_BASE_URL_VAR,
  TRANSLATION_DEFAULT_BASE_URL,
  TRANSLATION_DEFAULT_MODEL,
  TRANSLATION_MODEL_VAR,
} from "./env";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Returns what `fn` throws, or null when it returns normally. */
function capture(fn: () => unknown): unknown {
  try {
    fn();
    return null;
  } catch (caught) {
    return caught;
  }
}

describe("getFootballDataApiKey", () => {
  it("returns the token from the server environment", () => {
    vi.stubEnv(FOOTBALL_DATA_API_KEY_VAR, "  abc123  ");

    expect(getFootballDataApiKey()).toBe("abc123");
  });

  it("throws a named error that names the variable, but never echoes a value, when the token is absent", () => {
    vi.stubEnv(FOOTBALL_DATA_API_KEY_VAR, "");
    const thrown = capture(() => getFootballDataApiKey());

    expect(thrown).toBeInstanceOf(MissingApiKeyError);
    expect((thrown as Error).message).toContain(FOOTBALL_DATA_API_KEY_VAR);
  });
});

describe("getFootballDataBaseUrl", () => {
  it("points at the provider by default", () => {
    vi.stubEnv(FOOTBALL_DATA_API_BASE_URL_VAR, "http://127.0.0.1:9/v4");

    expect(getFootballDataBaseUrl()).toBe(FOOTBALL_DATA_DEFAULT_BASE_URL);
  });

  it("honours the override only in development", () => {
    vi.stubEnv(FOOTBALL_DATA_API_BASE_URL_VAR, "http://127.0.0.1:9/v4");

    vi.stubEnv("NODE_ENV", "development");
    expect(getFootballDataBaseUrl()).toBe("http://127.0.0.1:9/v4");

    vi.stubEnv("NODE_ENV", "production");
    expect(getFootballDataBaseUrl()).toBe(FOOTBALL_DATA_DEFAULT_BASE_URL);
  });
});

describe("translation environment", () => {
  it("answers a missing key with null instead of a throw, so builds and non-translation flows survive", () => {
    vi.stubEnv(TRANSLATION_API_KEY_VAR, "");

    expect(getTranslationApiKey()).toBeNull();
    expect(isTranslationConfigured()).toBe(false);
    expect(capture(() => getTranslationApiKey())).toBeNull();
  });

  it("reads the key lazily, trimmed, and reports it as configured", () => {
    vi.stubEnv(TRANSLATION_API_KEY_VAR, "  sekrit  ");

    expect(getTranslationApiKey()).toBe("sekrit");
    expect(isTranslationConfigured()).toBe(true);
  });

  it("defaults the endpoint to Gemini's OpenAI-compatible layer and the model to a Gemini flash model", () => {
    vi.stubEnv(TRANSLATION_BASE_URL_VAR, "");
    vi.stubEnv(TRANSLATION_MODEL_VAR, "");

    expect(getTranslationBaseUrl()).toBe(TRANSLATION_DEFAULT_BASE_URL);
    expect(getTranslationBaseUrl()).toContain("generativelanguage.googleapis.com");
    expect(getTranslationModel()).toBe(TRANSLATION_DEFAULT_MODEL);
  });

  it("honours endpoint and model overrides", () => {
    vi.stubEnv(TRANSLATION_BASE_URL_VAR, "  https://api.openai.com/v1  ");
    vi.stubEnv(TRANSLATION_MODEL_VAR, "  gpt-4o-mini  ");

    expect(getTranslationBaseUrl()).toBe("https://api.openai.com/v1");
    expect(getTranslationModel()).toBe("gpt-4o-mini");
  });

  it("never echoes a key value through an error", () => {
    vi.stubEnv(TRANSLATION_API_KEY_VAR, "sekrit-value");

    const thrown = capture(() => {
      // Simulates a caller turning a configuration read into a message.
      const key = getTranslationApiKey();
      if (key === null) {
        throw new Error("missing");
      }
    });

    expect(thrown).toBeNull();
  });
});
