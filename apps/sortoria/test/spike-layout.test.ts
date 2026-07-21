import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createWorstCaseLayout } from "../src/features/table/spike/layout.js";

describe("renderer spike layout", () => {
  it("creates the exact 18-card worst case with bounded logical geometry", () => {
    const layout = createWorstCaseLayout();
    expect(layout).toHaveLength(18);
    expect(new Set(layout.map(({ id }) => id)).size).toBe(18);
    expect(
      layout.every(
        ({ x, y, rotation, z }) =>
          x >= 0 &&
          x <= 10_000 &&
          y >= 0 &&
          y <= 10_000 &&
          Math.abs(rotation) <= 3 &&
          Number.isSafeInteger(z),
      ),
    ).toBe(true);
  });

  it("supports every contract card count from 1 through 18", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 18 }), (count) => {
        expect(createWorstCaseLayout(count)).toHaveLength(count);
      }),
    );
  });
});
