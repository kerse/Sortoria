import type { DragInteractionProfile, DragPointerType } from "./types.js";

export type PointerSample = Readonly<{ x: number; y: number; time: number }>;
export type Velocity = Readonly<{ x: number; y: number; speed: number }>;
export type AngularImpulse = Readonly<{
  deltaDegrees: number;
  initialVelocityDegreesPerMs: number;
  dampingPerMs: number;
}>;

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

export type FlightProjection = Readonly<{
  x: number;
  y: number;
  distance: number;
  durationMs: number;
  endVelocity: Velocity;
}>;

export function projectFlight(
  point: Readonly<{ x: number; y: number }>,
  velocity: Velocity,
  profile: DragInteractionProfile["inertia"],
): FlightProjection {
  if (!profile.enabled || velocity.speed < profile.minimumReleaseVelocity)
    return { ...point, distance: 0, durationMs: 0, endVelocity: { x: 0, y: 0, speed: 0 } };
  const speedLimit = Math.max(profile.maximumReleaseVelocity, 0.001);
  const speed = Math.min(velocity.speed, speedLimit);
  const speedRatio = Math.min(1, speed / speedLimit);
  let durationMs =
    profile.minimumFlightDurationMs +
    (profile.maximumFlightDurationMs - profile.minimumFlightDurationMs) * speedRatio;
  const dragPerMs = profile.airDragPerSecond / 1000;
  let distance =
    dragPerMs > 0
      ? (speed / dragPerMs) * (1 - Math.exp(-dragPerMs * durationMs))
      : speed * durationMs;
  if (distance > profile.maximumFlightDistance) {
    distance = profile.maximumFlightDistance;
    durationMs =
      dragPerMs > 0
        ? -Math.log(Math.max(0.000001, 1 - (distance * dragPerMs) / speed)) / dragPerMs
        : distance / speed;
  }
  distance = Math.max(0, distance);
  if (distance === 0 || velocity.speed === 0)
    return { ...point, distance: 0, durationMs: 0, endVelocity: { x: 0, y: 0, speed: 0 } };
  const directionX = velocity.x / velocity.speed;
  const directionY = velocity.y / velocity.speed;
  const x = point.x + (velocity.x / velocity.speed) * distance;
  const y = point.y + (velocity.y / velocity.speed) * distance;
  const endSpeed = dragPerMs > 0 ? speed * Math.exp(-dragPerMs * durationMs) : speed;
  return {
    x,
    y,
    distance,
    durationMs,
    endVelocity: { x: directionX * endSpeed, y: directionY * endSpeed, speed: endSpeed },
  };
}

export type SurfaceSlideProjection = Readonly<{
  x: number;
  y: number;
  distance: number;
  durationMs: number;
  initialSpeed: number;
  deceleration: number;
}>;

export function projectSurfaceSlide(
  point: Readonly<{ x: number; y: number }>,
  velocity: Velocity,
  material: DragInteractionProfile["material"],
): SurfaceSlideProjection {
  const speed = velocity.speed * material.surfaceVelocityTransfer;
  const stopped = { ...point, distance: 0, durationMs: 0, initialSpeed: 0, deceleration: 0 };
  if (speed <= 0 || material.maximumSlideDistance <= 0 || material.maximumSlideDurationMs <= 0)
    return stopped;
  const deceleration = material.surfaceFriction;
  let durationMs = Math.min(
    material.maximumSlideDurationMs,
    deceleration > 0 ? speed / deceleration : material.maximumSlideDurationMs,
  );
  let distance = speed * durationMs - 0.5 * deceleration * durationMs * durationMs;
  if (distance > material.maximumSlideDistance) {
    distance = material.maximumSlideDistance;
    durationMs =
      deceleration > 0
        ? (speed - Math.sqrt(Math.max(0, speed * speed - 2 * deceleration * distance))) /
          deceleration
        : distance / speed;
  }
  if (distance <= 0 || velocity.speed === 0) return stopped;
  return {
    x: point.x + (velocity.x / velocity.speed) * distance,
    y: point.y + (velocity.y / velocity.speed) * distance,
    distance,
    durationMs,
    initialSpeed: speed,
    deceleration,
  };
}

export function projectAngularImpulse(
  velocity: Velocity,
  grabOffset: Readonly<{ x: number; y: number }>,
  card: Readonly<{ width: number; height: number }>,
  profile: DragInteractionProfile,
  directionRandomUnit: number,
  magnitudeRandomUnit = 0.5,
): AngularImpulse {
  const stopped = { deltaDegrees: 0, initialVelocityDegreesPerMs: 0, dampingPerMs: 0 };
  if (
    profile.rotationEnabled === false ||
    !profile.inertia.enabled ||
    velocity.speed < profile.inertia.minimumReleaseVelocity
  )
    return stopped;
  const speedRange = Math.max(
    0.001,
    profile.inertia.maximumReleaseVelocity - profile.inertia.minimumReleaseVelocity,
  );
  const speedRatio = Math.sqrt(
    Math.min(
      1,
      Math.max(0, (velocity.speed - profile.inertia.minimumReleaseVelocity) / speedRange),
    ),
  );
  const directionX = velocity.x / Math.max(velocity.speed, 0.001);
  const directionY = velocity.y / Math.max(velocity.speed, 0.001);
  const normalizedX = grabOffset.x / Math.max(card.width / 2, 1);
  const normalizedY = grabOffset.y / Math.max(card.height / 2, 1);
  const torque = normalizedX * directionY - normalizedY * directionX;
  const positiveProbability = 0.5 + Math.min(1, Math.max(-1, torque)) * 0.05;
  const direction = Math.min(1, Math.max(0, directionRandomUnit)) < positiveProbability ? 1 : -1;
  const maximumDelta =
    profile.material.placementRotationJitterDegrees +
    (profile.material.throwRotationJitterDegrees -
      profile.material.placementRotationJitterDegrees) *
      speedRatio;
  const leverage = Math.min(1, Math.abs(torque));
  const magnitudeVariation = 0.88 + Math.min(1, Math.max(0, magnitudeRandomUnit)) * 0.24;
  const magnitude = maximumDelta * (0.55 + 0.45 * leverage) * magnitudeVariation;
  const deltaDegrees = direction * Math.min(8, Math.max(0, magnitude));
  const dampingPerMs = 0.006;
  return {
    deltaDegrees,
    initialVelocityDegreesPerMs: deltaDegrees * dampingPerMs,
    dampingPerMs,
  };
}
