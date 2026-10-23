import { describe, expect, it } from "vitest";
import {
  alphaShapeContains,
  extractAlphaShape,
} from "../src/features/table/rendering/alpha-shape.js";

function raster(rows: string[]) {
  const data = new Uint8ClampedArray(rows.length * (rows[0]?.length ?? 0) * 4);
  rows
    .join("")
    .split("")
    .forEach((pixel, index) => {
      data[index * 4 + 3] = pixel === "#" ? 255 : 0;
    });
  const shape = extractAlphaShape(data, rows[0]?.length ?? 0, rows.length);
  if (!shape) throw new Error("Expected a silhouette");
  return shape;
}

describe("alpha silhouettes", () => {
  it("keeps holes and detached islands transparent for hit testing", () => {
    const shape = raster([".###.", ".#.#.", ".###.", ".....", "#...."]);
    expect(alphaShapeContains(shape, 0.5, 0.3)).toBe(false);
    expect(alphaShapeContains(shape, 0.3, 0.3)).toBe(true);
    expect(alphaShapeContains(shape, 0.1, 0.9)).toBe(true);
    expect(alphaShapeContains(shape, 0.1, 0.7)).toBe(false);
    expect(alphaShapeContains(shape, 1, 0)).toBe(false);
    expect(alphaShapeContains(shape, -0.01, 0.5)).toBe(false);
    expect((shape.path.match(/M/g) ?? []).length).toBe(5);
  });

  it("derives silhouette mass and wall hull from visible pixels, ignoring transparent padding", () => {
    const shape = raster(["##..", "##.."]);
    expect(shape.center.x).toBeCloseTo(0.25);
    expect(shape.center.y).toBeCloseTo(0.5);
    expect(shape.variance.x).toBeCloseTo(0.5 ** 2 / 12);
    expect(shape.variance.y).toBeCloseTo(1 / 12);
    expect(Math.max(...shape.contour.map(({ x }) => x))).toBe(0.5);
    expect(shape.contour).toHaveLength(4);
  });

  it("rejects empty artwork and validates buffer dimensions", () => {
    expect(extractAlphaShape(new Uint8Array(16), 2, 2)).toBeNull();
    expect(() => extractAlphaShape(new Uint8Array(4), 2, 2)).toThrow(RangeError);
    expect(() => extractAlphaShape([], 0, 1)).toThrow(RangeError);
  });

  it("excludes barely visible antialiasing from the physical shape", () => {
    const data = new Uint8Array(8);
    data[3] = 10;
    data[7] = 255;
    const shape = extractAlphaShape(data, 2, 1);
    expect(shape?.center.x).toBeCloseTo(0.75);
  });
});
