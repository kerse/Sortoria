import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  logicalPlacementProperties,
  projectPlacement,
  surfaceExitFraction,
  unprojectPlacement,
} from "../src/features/table/rendering/geometry.js";

describe("table geometry adapter", () => {
  it("tracks the last crossed field on diagonal overshoots and ignores missed fields", () => {
    const start = { x: 40, y: 180 };
    const end = { x: 140, y: -200 };
    const left = { left: 0, top: 0, width: 100, height: 100 };
    const right = { left: 104, top: 0, width: 100, height: 100 };
    expect(surfaceExitFraction(start, end, left)).toBeCloseTo(180 / 380);
    expect(surfaceExitFraction(start, end, right)).toBeNull();
    expect(surfaceExitFraction({ x: 20, y: 20 }, { x: 20, y: 20 }, left)).toBe(1);
    expect(surfaceExitFraction({ x: -10, y: 20 }, { x: -10, y: 200 }, left)).toBeNull();
  });
  it("projects logical endpoints onto the card travel rectangle", () => {
    expect(
      projectPlacement(
        { containerId: "table", x: 0, y: 0, z: 3 },
        { width: 360, height: 240 },
        { width: 120, height: 80 },
      ),
    ).toEqual({ left: 0, top: 0, z: 3 });
    expect(
      projectPlacement(
        { containerId: "table", x: 10_000, y: 10_000, z: 3 },
        { width: 360, height: 240 },
        { width: 120, height: 80 },
      ),
    ).toEqual({ left: 240, top: 160, z: 3 });
  });

  it("keeps every valid placement bounded across responsive sizes", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 1, max: 1000 }),
        fc.integer({ min: 1, max: 1000 }),
        fc.integer({ min: 1, max: 400 }),
        fc.integer({ min: 1, max: 400 }),
        (x, y, width, height, cardWidth, cardHeight) => {
          const result = projectPlacement(
            { containerId: "table", x, y, z: 0 },
            { width, height },
            { width: cardWidth, height: cardHeight },
          );
          expect(result.left).toBeGreaterThanOrEqual(0);
          expect(result.top).toBeGreaterThanOrEqual(0);
          expect(result.left).toBeLessThanOrEqual(Math.max(0, width - cardWidth));
          expect(result.top).toBeLessThanOrEqual(Math.max(0, height - cardHeight));
        },
      ),
    );
  });

  it("rejects invalid logical coordinates and dimensions", () => {
    expect(() =>
      projectPlacement(
        { containerId: "table", x: -1, y: 0, z: 0 },
        { width: 10, height: 10 },
        { width: 1, height: 1 },
      ),
    ).toThrow("integer basis points");
    expect(() =>
      projectPlacement(
        { containerId: "table", x: 0, y: 0, z: 0 },
        { width: Number.NaN, height: 10 },
        { width: 1, height: 1 },
      ),
    ).toThrow("container width");
  });

  it("creates validated CSS properties without viewport pixels", () => {
    expect(logicalPlacementProperties({ containerId: "food", x: 1250, y: 7500, z: 4 }, -3)).toEqual(
      {
        "--logical-x": "1250",
        "--logical-y": "7500",
        "--card-rotation": "-3deg",
        zIndex: "4",
      },
    );
  });

  it("round-trips projection across repeated responsive sizes within rounding tolerance", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.array(fc.integer({ min: 180, max: 1200 }), { minLength: 2, maxLength: 20 }),
        (x, y, widths) => {
          for (const width of widths) {
            const container = { width, height: Math.round(width * 0.75) };
            const card = { width: Math.min(160, width), height: Math.min(120, width) };
            const projected = projectPlacement(
              { containerId: "table", x, y, z: 0 },
              container,
              card,
            );
            const logical = unprojectPlacement(projected.left, projected.top, container, card);
            const travelX = Math.max(0, container.width - card.width);
            const travelY = Math.max(0, container.height - card.height);
            if (travelX > 0)
              expect(Math.abs(logical.x - x)).toBeLessThanOrEqual(5_000 / travelX + 1);
            if (travelY > 0)
              expect(Math.abs(logical.y - y)).toBeLessThanOrEqual(5_000 / travelY + 1);
          }
        },
      ),
    );
  });
});
