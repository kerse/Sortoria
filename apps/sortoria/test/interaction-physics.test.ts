import { describe, expect, it } from "vitest";
import {
  activationDistance,
  BASELINE_DRAG_INTERACTION_PROFILE,
  estimateReleaseVelocity,
  projectAngularImpulse,
  projectFlight,
  projectSurfaceSlide,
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

  it("projects only releases above threshold and smoothly bounds flight", () => {
    const inertia = BASELINE_DRAG_INTERACTION_PROFILE.inertia;
    expect(projectFlight({ x: 4, y: 7 }, { x: 0.1, y: 0, speed: 0.1 }, inertia)).toEqual({
      x: 4,
      y: 7,
      distance: 0,
      durationMs: 0,
      endVelocity: { x: 0, y: 0, speed: 0 },
    });
    const projected = projectFlight({ x: 0, y: 0 }, { x: 40, y: 0, speed: 40 }, inertia);
    expect(projected.x).toBe(inertia.maximumFlightDistance);
    expect(projected.y).toBe(0);
    expect(projected.distance).toBe(inertia.maximumFlightDistance);
    expect(projected.durationMs).toBeLessThanOrEqual(inertia.maximumFlightDurationMs);
    expect(projected.endVelocity.speed).toBeLessThan(inertia.maximumReleaseVelocity);
  });

  it("converts residual flight velocity into a friction-limited surface slide", () => {
    const material = BASELINE_DRAG_INTERACTION_PROFILE.material;
    const slide = projectSurfaceSlide({ x: 10, y: 20 }, { x: 1, y: 0, speed: 1 }, material);
    expect(slide.x).toBeGreaterThan(10);
    expect(slide.y).toBe(20);
    expect(slide.distance).toBeLessThanOrEqual(material.maximumSlideDistance);
    expect(slide.durationMs).toBeLessThanOrEqual(material.maximumSlideDurationMs);
  });

  it("keeps a moderate landing visibly sliding without adding fixed distance", () => {
    const material = BASELINE_DRAG_INTERACTION_PROFILE.material;
    const slide = projectSurfaceSlide({ x: 0, y: 0 }, { x: 0.5, y: 0, speed: 0.5 }, material);
    expect(slide.distance).toBeGreaterThan(30);
    expect(slide.durationMs).toBeGreaterThan(120);
  });

  it("slides farther when more flight velocity reaches the table", () => {
    const material = BASELINE_DRAG_INTERACTION_PROFILE.material;
    const slow = projectSurfaceSlide({ x: 0, y: 0 }, { x: 0.4, y: 0, speed: 0.4 }, material);
    const medium = projectSurfaceSlide({ x: 0, y: 0 }, { x: 0.8, y: 0, speed: 0.8 }, material);
    const fast = projectSurfaceSlide({ x: 0, y: 0 }, { x: 1.2, y: 0, speed: 1.2 }, material);
    expect(medium.distance).toBeGreaterThan(slow.distance * 2);
    expect(fast.distance).toBeGreaterThan(medium.distance);
    expect(fast.durationMs).toBeGreaterThan(medium.durationMs);
  });

  it("preserves monotonic residual momentum across increasingly strong throws", () => {
    const inertia = BASELINE_DRAG_INTERACTION_PROFILE.inertia;
    const material = BASELINE_DRAG_INTERACTION_PROFILE.material;
    const distances = [0.8, 1.6, 3.2, 6].map((speed) => {
      const flight = projectFlight({ x: 0, y: 0 }, { x: speed, y: 0, speed }, inertia);
      return projectSurfaceSlide(flight, flight.endVelocity, material).distance;
    });
    expect(distances).toEqual([...distances].sort((left, right) => left - right));
    expect(distances.at(-1)).toBeGreaterThan((distances[0] ?? 0) * 4);
  });

  it("derives a bounded angular impulse from speed, direction, and grab offset", () => {
    const profile = BASELINE_DRAG_INTERACTION_PROFILE;
    const careful = projectAngularImpulse(
      { x: 0.3, y: 0, speed: 0.3 },
      { x: 0, y: -30 },
      { width: 120, height: 80 },
      profile,
      0.5,
    );
    const fastTopGrab = projectAngularImpulse(
      { x: 5, y: 0, speed: 5 },
      { x: 0, y: -30 },
      { width: 120, height: 80 },
      profile,
      0.5,
    );
    const fastBottomGrab = projectAngularImpulse(
      { x: 5, y: 0, speed: 5 },
      { x: 0, y: 30 },
      { width: 120, height: 80 },
      profile,
      0.5,
    );
    expect(Math.abs(fastTopGrab.deltaDegrees)).toBeGreaterThan(Math.abs(careful.deltaDegrees));
    expect(fastTopGrab.deltaDegrees).toBeGreaterThan(0);
    expect(fastBottomGrab.deltaDegrees).toBeLessThan(0);
    expect(Math.abs(fastTopGrab.deltaDegrees)).toBeGreaterThanOrEqual(4);
    expect(Math.abs(fastTopGrab.deltaDegrees)).toBeLessThanOrEqual(8);
    expect(fastTopGrab.initialVelocityDegreesPerMs).not.toBe(0);
    expect(fastTopGrab.dampingPerMs).toBeGreaterThan(0);
  });

  it("keeps repeated right-thumb throws visually balanced instead of locking their direction", () => {
    const profile = BASELINE_DRAG_INTERACTION_PROFILE;
    const impulses = Array.from({ length: 1000 }, (_, index) =>
      projectAngularImpulse(
        { x: -1.5, y: -4.77, speed: 5 },
        { x: 30, y: 12 },
        { width: 120, height: 80 },
        profile,
        index / 999,
        ((index * 613) % 997) / 996,
      ),
    );
    const leftRatio =
      impulses.filter(({ deltaDegrees }) => deltaDegrees < 0).length / impulses.length;
    const magnitudes = new Set(
      impulses.map(({ deltaDegrees }) => Math.round(Math.abs(deltaDegrees) * 100)),
    );
    expect(leftRatio).toBeGreaterThanOrEqual(0.5);
    expect(leftRatio).toBeLessThanOrEqual(0.55);
    expect(magnitudes.size).toBeGreaterThan(10);
  });
});
