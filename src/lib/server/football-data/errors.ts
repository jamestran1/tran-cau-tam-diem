export type ProviderErrorKind = "rate_limited" | "http" | "network" | "timeout" | "invalid_response";

/** A failed call to the provider. Never carries the API key or request headers. */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  /** HTTP status when the provider answered. */
  readonly status: number | null;
  /** Milliseconds the provider asked us to wait, when it sent `Retry-After`. */
  readonly retryAfterMs: number | null;

  constructor(
    kind: ProviderErrorKind,
    options: { status?: number | null; retryAfterMs?: number | null; message?: string; cause?: unknown } = {},
  ) {
    super(options.message ?? defaultMessage(kind, options.status ?? null), { cause: options.cause });
    this.name = "ProviderError";
    this.kind = kind;
    this.status = options.status ?? null;
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

function defaultMessage(kind: ProviderErrorKind, status: number | null): string {
  switch (kind) {
    case "rate_limited":
      return `Provider rate limit reached (${status ?? 429})`;
    case "http":
      return `Provider responded with HTTP ${status ?? "error"}`;
    case "timeout":
      return "Provider request timed out";
    case "network":
      return "Provider could not be reached";
    case "invalid_response":
      return "Provider returned a body that could not be parsed";
  }
}
