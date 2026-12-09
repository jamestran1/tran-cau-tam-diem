import "server-only";

/** Name of the environment variable holding the football-data.org API token. */
export const FOOTBALL_DATA_API_KEY_VAR = "FOOTBALL_DATA_API_KEY";

/**
 * Development-only override for the provider base URL. Lets a developer point
 * the client at another host (for example a local proxy that is later stopped)
 * to rehearse the degraded states. Ignored outside development.
 */
export const FOOTBALL_DATA_API_BASE_URL_VAR = "FOOTBALL_DATA_API_BASE_URL";

export const FOOTBALL_DATA_DEFAULT_BASE_URL = "https://api.football-data.org/v4";

/** Thrown when the provider token is missing. Never include the token value in messages. */
export class MissingApiKeyError extends Error {
  constructor() {
    super(`Missing ${FOOTBALL_DATA_API_KEY_VAR}. Set it in .env.local (see .env.example) or in the host's environment variables.`);
    this.name = "MissingApiKeyError";
  }
}

/**
 * Reads the provider token from the server environment.
 *
 * Called lazily (never at module scope) so `next build` succeeds on CI and
 * hosting platforms where the token is only present at runtime.
 */
export function getFootballDataApiKey(): string {
  const key = process.env[FOOTBALL_DATA_API_KEY_VAR]?.trim();
  if (!key) {
    throw new MissingApiKeyError();
  }
  return key;
}

/** Base URL for provider requests. See {@link FOOTBALL_DATA_API_BASE_URL_VAR}. */
export function getFootballDataBaseUrl(): string {
  const override =
    process.env.NODE_ENV === "development"
      ? process.env[FOOTBALL_DATA_API_BASE_URL_VAR]?.trim()
      : "";
  return override || FOOTBALL_DATA_DEFAULT_BASE_URL;
}

/** Name of the environment variable holding the LLM translation API token. */
export const TRANSLATION_API_KEY_VAR = "TRANSLATION_API_KEY";

/** Name of the optional environment variable overriding the translation endpoint. */
export const TRANSLATION_BASE_URL_VAR = "TRANSLATION_BASE_URL";

/** Name of the optional environment variable naming the translation model. */
export const TRANSLATION_MODEL_VAR = "TRANSLATION_MODEL";

/**
 * The translation endpoint, an OpenAI-compatible `/chat/completions` host.
 * Gemini's compatibility layer is the default so a free-tier key works with
 * no further setup; OpenAI, OpenRouter, Groq or a self-hosted server work by
 * overriding this and {@link TRANSLATION_MODEL_VAR}.
 */
export const TRANSLATION_DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

/** The model translations are asked of, when the environment names none. */
export const TRANSLATION_DEFAULT_MODEL = "gemini-3.5-flash-lite";

/**
 * Reads the translation token from the server environment, or null when none
 * is set: translation is an optional feature, and a missing key must never
 * throw a build or a page.
 *
 * Called lazily (never at module scope) and never logged or sent to the client.
 */
export function getTranslationApiKey(): string | null {
  return process.env[TRANSLATION_API_KEY_VAR]?.trim() || null;
}

/** Base URL of the translation endpoint. See {@link TRANSLATION_DEFAULT_BASE_URL}. */
export function getTranslationBaseUrl(): string {
  return process.env[TRANSLATION_BASE_URL_VAR]?.trim() || TRANSLATION_DEFAULT_BASE_URL;
}

/** The translation model to ask for. See {@link TRANSLATION_DEFAULT_MODEL}. */
export function getTranslationModel(): string {
  return process.env[TRANSLATION_MODEL_VAR]?.trim() || TRANSLATION_DEFAULT_MODEL;
}

/** True when a translation token is set, so callers can skip the network entirely when it is not. */
export function isTranslationConfigured(): boolean {
  return getTranslationApiKey() !== null;
}
