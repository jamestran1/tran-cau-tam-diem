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
