import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// `server-only` only resolves to a no-op under the `react-server` export
// condition (how Next.js loads Server Components). Outside that it throws on
// import, so replace it for every test that pulls in a server module.
vi.mock("server-only", () => ({}));

// Vitest runs without `globals`, so Testing Library cannot register its own
// cleanup hook and unmounted trees would leak between tests.
afterEach(() => {
  cleanup();
});
