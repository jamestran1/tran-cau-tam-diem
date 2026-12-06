import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "../../tests/helpers/contrast";

// Vitest always runs from the project root, where `src/` lives.
const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

/** The declarations between the braces that follow `opener`, e.g. one scheme's tokens. */
function declarationsAfter(opener: string): string {
  const start = css.indexOf(opener);
  if (start < 0) {
    throw new Error(`globals.css no longer contains "${opener}"`);
  }
  return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
}

/** The `#RRGGBB` tokens of a block by name: `--live: #dc2626` becomes `live`. */
function coloursOf(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));
}

const light = coloursOf(declarationsAfter(":root {"));
const dark = coloursOf(declarationsAfter("@media (prefers-color-scheme: dark)"));

/**
 * Text and the surface the components print it on. One entry per place a
 * colour is used, so a token cannot be retuned without showing which text
 * it affects.
 */
const PRINTED_ON: ReadonlyArray<readonly [text: string, background: string]> = [
  // Body text, the draw square and the grey reason chips.
  ["foreground", "surface"],
  ["foreground", "surface-muted"],
  ["muted", "background"],
  ["muted", "surface"],
  ["muted", "surface-muted"],
  // Links and the highlighted navigation entry; the win square.
  ["accent", "background"],
  ["accent", "surface"],
  ["accent-foreground", "accent"],
  ["accent-strong", "surface"],
  // The live score and status, the live badge, and the loss square.
  ["live", "background"],
  ["live", "surface"],
  ["live", "live-soft"],
  ["accent-foreground", "live"],
  // The three hotness tiers: verdict text on a card, and the score and news badges.
  ["hot", "surface"],
  ["warm", "surface"],
  ["mild", "surface"],
  ["hot", "hot-soft"],
  ["warm", "warm-soft"],
  ["mild", "mild-soft"],
];

describe("colour palette", () => {
  it("defines the same colours in both schemes, so none is left with its light value after dark mode", () => {
    expect(Object.keys(light).length).toBeGreaterThan(10);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });

  it("gives every Tailwind colour of the theme a token behind it", () => {
    const theme = declarationsAfter("@theme inline");
    const tokens = [...theme.matchAll(/--color-[a-z-]+:\s*var\(--([a-z-]+)\)/g)].map(([, name]) => name);
    expect(tokens.length).toBeGreaterThan(10);
    for (const name of tokens) {
      expect(light[name], `--color-${name}`).toBeDefined();
    }
  });

  describe.each([
    ["light", light],
    ["dark", dark],
  ] as const)("in the %s scheme", (_scheme, palette) => {
    it.each(PRINTED_ON)("keeps %s on %s readable", (text, background) => {
      const ratio = contrast(palette[text], palette[background]);
      // The bar for text of its size; the smallest of these is 10 px.
      expect(ratio, `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    });
  });
});
