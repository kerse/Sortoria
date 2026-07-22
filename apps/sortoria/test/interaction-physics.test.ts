import { describe, expect, it } from "vitest";
import {
  activationDistance,
  BASELINE_DRAG_INTERACTION_PROFILE,
  estimateReleaseVelocity,
  projectInertia,
} from "../src/features/table/input/index.js";

describe("card interaction physics", () => {
  it("uses pointer-specific activation thresholds", () => {
    expect(activationDistance(BASELINE_DRAG_INTERACTION_PROFILE, "touch")).toBe(3);
    expect(activationDistance(BASELINE_DRAG_INTERACTION_PROFILE, "pen")).toBe(8);
    expect(activationDistance(BASELINE_DRAG_INTERACTION_PROFILE, "mouse")).toBe(8);
    expect(activationDistance(BASELINE_DRAG_INTERACTION_PROFILE, "unknown")).toBe(8);
  });

  it("estimates velocity from a bounded trailing window", () => {
    const velocity = estimateReleaseVelocity(
      [
        { x: 0, y: 0, time: 0 },
        { x: 10, y: 0, time: 50 },
        { x: 50, y: 0, time: 100 },
      ],
      60,
    );
    expect(velocity.x).toBeCloseTo(0.7);
    expect(velocity.y).toBe(0);
    expect(velocity.speed).toBeCloseTo(0.7);
  });

  it("projects only releases above threshold and clamps distance and duration", () => {
    const inertia = BASELINE_DRAG_INTERACTION_PROFILE.inertia;
    expect(projectInertia({ x: 4, y: 7 }, { x: 0.1, y: 0, speed: 0.1 }, inertia)).toEqual({
      x: 4,
      y: 7,
      distance: 0,
      durationMs: 0,
    });
    const projected = projectInertia({ x: 0, y: 0 }, { x: 4, y: 0, speed: 4 }, inertia);
    expect(projected.x).toBe(inertia.maximumDistance);
    expect(projected.y).toBe(0);
    expect(projected.distance).toBe(inertia.maximumDistance);
    expect(projected.durationMs).toBeLessThanOrEqual(inertia.maximumDurationMs);
  });
});
