import type { DragInteractionProfile, DragPointerType } from "./types.js";

export type PointerSample = Readonly<{ x: number; y: number; time: number }>;
export type Velocity = Readonly<{ x: number; y: number; speed: number }>;

export function dragPointerType(pointerType: string): DragPointerType {
  if (pointerType === "touch" || pointerType === "pen") return pointerType;
  return "mouse";
}

export function activationDistance(profile: DragInteractionProfile, pointerType: string): number {
  return profile.activationDistance[dragPointerType(pointerType)];
}

export function estimateReleaseVelocity(
  samples: readonly PointerSample[],
  windowMs: number,
): Velocity {
  const last = samples.at(-1);
  if (!last || samples.length < 2 || !Number.isFinite(windowMs) || windowMs <= 0)
    return { x: 0, y: 0, speed: 0 };
  const cutoff = last.time - windowMs;
  let first: PointerSample = samples[0] ?? last;
  const afterIndex = samples.findIndex(({ time }) => time >= cutoff);
  if (afterIndex > 0) {
    const before = samples[afterIndex - 1];
    const after = samples[afterIndex];
    if (before && after && after.time > before.time) {
      const ratio = (cutoff - before.time) / (after.time - before.time);
      first = {
        x: before.x + (after.x - before.x) * ratio,
        y: before.y + (after.y - before.y) * ratio,
        time: cutoff,
      };
    }
  }
  const elapsed = last.time - first.time;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return { x: 0, y: 0, speed: 0 };
  const x = (last.x - first.x) / elapsed;
  const y = (last.y - first.y) / elapsed;
  return { x, y, speed: Math.hypot(x, y) };
}

export function projectInertia(
  point: Readonly<{ x: number; y: number }>,
  velocity: Velocity,
  profile: DragInteractionProfile["inertia"],
): Readonly<{ x: number; y: number; distance: number; durationMs: number }> {
  if (!profile.enabled || velocity.speed < profile.minimumReleaseVelocity)
    return { ...point, distance: 0, durationMs: 0 };
  const requestedDistance = velocity.speed * profile.distanceGainMs;
  const distance = Math.min(profile.maximumDistance, Math.max(0, requestedDistance));
  if (distance === 0 || velocity.speed === 0) return { ...point, distance: 0, durationMs: 0 };
  const x = point.x + (velocity.x / velocity.speed) * distance;
  const y = point.y + (velocity.y / velocity.speed) * distance;
  const durationMs = Math.min(
    profile.maximumDurationMs,
    Math.max(80, distance / Math.max(velocity.speed * 0.7, 0.001)),
  );
  return { x, y, distance, durationMs };
}
