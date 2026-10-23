import { describe, expect, it } from "vitest";
import {
  advanceBounce,
  type BounceBounds,
  type BounceCard,
} from "../src/features/table/input/bounce.js";

const bounds: BounceBounds = { left: 0, right: 100, top: 0, bottom: 100 };
const card: BounceCard = { width: 20, height: 10 };

describe("card wall bounce physics", () => {
  it("advances freely when the rotated card stays inside the bounds", () => {
    expect(
      advanceBounce(
        { x: 50, y: 50, rotation: 10, vx: 0.5, vy: -0.25, angularVelocity: 0.1 },
        bounds,
        card,
        20,
      ),
    ).toEqual({
      x: 60,
      y: 45,
      rotation: expect.closeTo(12),
      vx: 0.5,
      vy: -0.25,
      angularVelocity: 0.1,
    });
  });

  it("reflects a centered face impact while preserving its incidence angle", () => {
    const bounced = advanceBounce(
      { x: 80, y: 50, rotation: 0, vx: 1, vy: 0.5, angularVelocity: 0 },
      bounds,
      card,
      12,
    );
    expect(bounced.vx).toBeCloseTo(-1);
    expect(bounced.vy).toBe(0.5);
    expect(bounced.angularVelocity).toBeCloseTo(0);
    expect(bounced.rotation).toBeCloseTo(0);
    expect(bounced.x).toBeLessThanOrEqual(90);
    expect(Math.abs(bounced.vy / bounced.vx)).toBeCloseTo(0.5);
  });

  it("uses the rotated contact face to transfer an off-center impact into spin", () => {
    const rotatedCard = { width: 40, height: 20 };
    const bounced = advanceBounce(
      { x: 70, y: 50, rotation: 20, vx: 1, vy: 0, angularVelocity: 0 },
      bounds,
      rotatedCard,
      8,
    );
    expect(bounced.vx).toBeLessThan(0);
    expect(Math.abs(bounced.angularVelocity)).toBeGreaterThan(0);
    expect(Number.isFinite(bounced.rotation)).toBe(true);
    const halfWidth = rotatedCard.width / 2;
    const halfHeight = rotatedCard.height / 2;
    const angle = (bounced.rotation * Math.PI) / 180;
    const extentX = Math.abs(Math.cos(angle)) * halfWidth + Math.abs(Math.sin(angle)) * halfHeight;
    expect(bounced.x + extentX).toBeLessThanOrEqual(bounds.right + 0.0001);
  });

  it("uses a triangular silhouette whose wall support is inside its image box", () => {
    const triangle: BounceCard = {
      width: 40,
      height: 40,
      contour: [
        { x: 0.25, y: 0.2 },
        { x: 0.75, y: 0.2 },
        { x: 0.5, y: 0.9 },
      ],
    };
    const start = { x: 75, y: 50, rotation: 0, vx: 1, vy: 0, angularVelocity: 0 };
    const silhouetteResult = advanceBounce(start, bounds, triangle, 8);
    const boxResult = advanceBounce(start, bounds, { width: 40, height: 40 }, 8);

    expect(silhouetteResult.x).toBeCloseTo(83);
    expect(silhouetteResult.vx).toBe(1);
    expect(boxResult.vx).toBeLessThan(0);
  });

  it("uses extreme contour vertices as angular contact points", () => {
    const triangle: BounceCard = {
      width: 40,
      height: 40,
      inertia: 200,
      contour: [
        { x: 0.25, y: 0.2 },
        { x: 0.75, y: 0.2 },
        { x: 0.5, y: 0.9 },
      ],
    };
    const bounced = advanceBounce(
      { x: 85, y: 50, rotation: 0, vx: 1, vy: 0, angularVelocity: 0 },
      bounds,
      triangle,
      8,
    );

    expect(bounced.vx).toBeLessThan(0);
    expect(Math.abs(bounced.angularVelocity)).toBeGreaterThan(0);
  });

  it("places the image box around a supplied center of mass", () => {
    const offsetCard: BounceCard = { width: 20, height: 10, center: { x: 0.25, y: 0.5 } };
    const start = { x: 80, y: 50, rotation: 0, vx: 1, vy: 0, angularVelocity: 0 };
    const offsetResult = advanceBounce(start, bounds, offsetCard, 8);
    const centeredResult = advanceBounce(start, bounds, card, 8);

    expect(offsetResult.vx).toBeLessThan(0);
    expect(centeredResult.vx).toBe(1);
  });

  it("resolves a concave silhouette by its contour support rather than its image box", () => {
    const concave: BounceCard = {
      width: 40,
      height: 40,
      contour: [
        { x: 0.25, y: 0.1 },
        { x: 0.75, y: 0.1 },
        { x: 0.75, y: 0.35 },
        { x: 0.4, y: 0.35 },
        { x: 0.4, y: 0.65 },
        { x: 0.75, y: 0.65 },
        { x: 0.75, y: 0.9 },
        { x: 0.25, y: 0.9 },
      ],
    };
    const start = { x: 75, y: 50, rotation: 0, vx: 1, vy: 0, angularVelocity: 0 };
    const silhouetteResult = advanceBounce(start, bounds, concave, 8);
    const boxResult = advanceBounce(start, bounds, { width: 40, height: 40 }, 8);

    expect(silhouetteResult.x).toBeCloseTo(83);
    expect(silhouetteResult.vx).toBe(1);
    expect(boxResult.vx).toBeLessThan(0);
  });

  it("keeps an oversized card finite and centered on a degenerate axis", () => {
    const bounced = advanceBounce(
      { x: 100, y: 50, rotation: 0, vx: 5, vy: 0, angularVelocity: 0 },
      { left: 10, right: 15, top: 50, bottom: 50 },
      { width: 20, height: 10 },
      100,
    );
    expect(bounced.x).toBe(12.5);
    expect(bounced.y).toBe(50);
    expect(bounced.vx).toBe(0);
    expect(bounced.vy).toBe(0);
    for (const value of Object.values(bounced)) expect(Number.isFinite(value)).toBe(true);
  });
});

it("locks orientation through off-center silhouette impacts while reflecting linear velocity", () => {
  const bounced = advanceBounce(
    { x: 85, y: 50, rotation: 0, vx: 2, vy: 0.5, angularVelocity: 0.3 },
    { left: 0, right: 100, top: 0, bottom: 100 },
    {
      width: 20,
      height: 20,
      rotationLocked: true,
      contour: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0.5, y: 1 },
      ],
    },
    12,
  );
  expect(bounced.rotation).toBe(0);
  expect(bounced.angularVelocity).toBe(0);
  expect(bounced.vx).toBeLessThan(0);
  expect(bounced.vy).toBeCloseTo(0.5);
});
