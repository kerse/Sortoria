import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { designTokens, foundationToken } from "../src/index.js";

function relativeLuminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/gu)
    ?.map((channel) => Number.parseInt(channel, 16) / 255);
  if (channels?.length !== 3) throw new Error(`Invalid hex color: ${hex}`);
  const [red = 0, green = 0, blue = 0] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function toKebabCase(value: string): string {
  return value.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

function flattenTokens(
  value: object,
  prefix: readonly string[] = [],
): ReadonlyArray<readonly [string, string]> {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = [...prefix, toKebabCase(key)];
    return typeof child === "object" && child !== null
      ? flattenTokens(child, path)
      : [[path.join("-"), String(child)] as const];
  });
}

function normalizeCssValue(value: string): string {
  return value.trim().replace(/["']/gu, "").replace(/\s+/gu, " ").toLowerCase();
}

describe("design-tokens foundation", () => {
  it("exposes a public package entry", () => {
    expect(foundationToken).toBe("sortoria");
  });

  it.each([
    ["canvas body", designTokens.color.onCanvas, designTokens.color.canvas, 4.5],
    ["body", designTokens.color.text, designTokens.color.surface, 4.5],
    ["raised body", designTokens.color.text, designTokens.color.surfaceRaised, 4.5],
    ["muted body", designTokens.color.textMuted, designTokens.color.surface, 4.5],
    ["accent action", designTokens.color.onAccent, designTokens.color.accent, 4.5],
    ["error state", designTokens.color.error, designTokens.color.errorSurface, 4.5],
    ["success state", designTokens.color.success, designTokens.color.successSurface, 4.5],
    ["focus indicator", designTokens.color.focus, designTokens.color.surfaceRaised, 3],
    ["drop target", designTokens.color.dropTarget, designTokens.color.surface, 3],
  ])("meets contrast for %s", (_name, foreground, background, minimum) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(minimum);
  });

  it("provides non-motion reduced feedback values", () => {
    expect(designTokens.duration.instant).toBe("0ms");
    expect(designTokens.duration.reducedFade).toBe("80ms");
  });

  it("keeps every CSS export aligned with TypeScript", () => {
    const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
    const cssVariables = new Map(
      [...css.matchAll(/--([\w-]+):\s*([^;]+);/gu)].map((match) => [match[1], match[2]]),
    );

    for (const [name, value] of flattenTokens(designTokens)) {
      expect(normalizeCssValue(cssVariables.get(name) ?? "missing")).toBe(normalizeCssValue(value));
    }
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
