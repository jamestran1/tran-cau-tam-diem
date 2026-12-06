// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FOOTBALL_DATA_API_BASE_URL_VAR,
  FOOTBALL_DATA_API_KEY_VAR,
  FOOTBALL_DATA_DEFAULT_BASE_URL,
  getFootballDataApiKey,
  getFootballDataBaseUrl,
  MissingApiKeyError,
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
