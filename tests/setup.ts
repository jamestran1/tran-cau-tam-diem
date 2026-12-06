import { afterEach, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { cleanup } from "@testing-library/react";

// `server-only` only resolves to a no-op under the `react-server` export
// condition (how Next.js loads Server Components). Outside that it throws on
// import, so replace it for every test that pulls in a server module.
vi.mock("server-only", () => ({}));

// next/image relies on the browser and the image optimizer; stand in a plain
// image so tests can still inspect sources, alternative text and load errors.
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => createElement("img", props),
}));

// next/link needs the router, which unit tests do not install.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & Record<string, unknown>) =>
    createElement("a", { href, ...rest }, children),
}));

// Vitest runs without `globals`, so Testing Library cannot register its own
// cleanup hook and unmounted trees would leak between tests.
afterEach(() => {
  cleanup();
});
