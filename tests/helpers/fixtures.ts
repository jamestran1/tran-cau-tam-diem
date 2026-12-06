import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Vitest always runs from the project root, where the config and `tests/` live.
// (`import.meta.url` is not a file: URL under the Vitest module runner.)
const FIXTURES_DIR = resolve(process.cwd(), "tests/fixtures/football-data");
const NEWS_FIXTURES_DIR = resolve(process.cwd(), "tests/fixtures/news");

/** Loads a recorded provider response from `tests/fixtures/football-data/`. */
export function loadFixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(resolve(FIXTURES_DIR, name), "utf8")) as T;
}

/** Loads a recorded news feed from `tests/fixtures/news/` as text, e.g. `loadNewsFixture("bbc-pl")`. */
export function loadNewsFixture(name: string): string {
  return readFileSync(resolve(NEWS_FIXTURES_DIR, name.includes(".") ? name : `${name}.xml`), "utf8");
}
