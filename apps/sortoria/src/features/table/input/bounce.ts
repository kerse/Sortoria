export type BounceState = Readonly<{
  /** Card center in world coordinates. */
  x: number;
  y: number;
  /** CSS rotation in degrees; positive values rotate clockwise. */
  rotation: number;
  /** Linear velocity in pixels per millisecond. */
  vx: number;
  vy: number;
  /** Angular velocity in degrees per millisecond. */
  angularVelocity: number;
}>;

export type BounceBounds = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

export type BounceCard = Readonly<{
  width: number;
  height: number;
  /** Optional polygon silhouette with coordinates normalized to the full image box. */
  contour?: readonly Point[];
  /** Normalized center of mass in the image box; state x/y locates this point. */
  center?: Point;
  /** Optional mass moment of inertia in pixel-squared units for unit mass. */
  inertia?: number;
  /** Keep orientation fixed, including at off-center wall contacts. */
  rotationLocked?: boolean;
}>;

type Point = Readonly<{ x: number; y: number }>;
type Normal = Point;

// Elastic wall response preserves the reflection angle; air and table friction dissipate energy.
const RESTITUTION = 1;
const MAX_STEP_MS = 4;
const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function corners(
  width: number,
  height: number,
  rotation: number,
  center: Point = { x: 0.5, y: 0.5 },
): readonly Point[] {
  const radians = rotation * DEGREES_TO_RADIANS;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [
    { x: -center.x * width, y: -center.y * height },
    { x: (1 - center.x) * width, y: -center.y * height },
    { x: (1 - center.x) * width, y: (1 - center.y) * height },
    { x: -center.x * width, y: (1 - center.y) * height },
  ].map(({ x, y }) => ({ x: x * cosine - y * sine, y: x * sine + y * cosine }));
}

function normalizedCenter(card: BounceCard): Point {
  const x = card.center?.x ?? 0.5;
  const y = card.center?.y ?? 0.5;
  return {
    x: Number.isFinite(x) && x >= 0 && x <= 1 ? x : 0.5,
    y: Number.isFinite(y) && y >= 0 && y <= 1 ? y : 0.5,
  };
}

function silhouettePoints(
  card: BounceCard,
  width: number,
  height: number,
  center: Point,
): readonly Point[] | null {
  const contour = card.contour;
  if (!contour || contour.length < 3) return null;
  if (
    contour.some(
      ({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1,
    )
  )
    return null;
  return contour.map(({ x, y }) => ({ x: (x - center.x) * width, y: (y - center.y) * height }));
}

function rotatePoints(points: readonly Point[], rotation: number): readonly Point[] {
  const radians = rotation * DEGREES_TO_RADIANS;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return points.map(({ x, y }) => ({ x: x * cosine - y * sine, y: x * sine + y * cosine }));
}

function supportFace(points: readonly Point[], outward: Normal): Point {
  let best = points[0] ?? { x: 0, y: 0 };
  let bestAlignment = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < points.length; index += 1) {
    const start = points[index];
    const end = points[(index + 1) % points.length];
    if (!start || !end) continue;
    const edgeX = end.x - start.x;
    const edgeY = end.y - start.y;
    const edgeLength = Math.hypot(edgeX, edgeY);
    if (edgeLength === 0) continue;
    // In screen coordinates this is the outward normal for the clockwise corner order.
    const alignment = (edgeY * outward.x - edgeX * outward.y) / edgeLength;
    if (alignment > bestAlignment) {
      bestAlignment = alignment;
      best = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    }
  }
  return best;
}

function supportVertices(points: readonly Point[], outward: Normal): Point {
  const maximum = Math.max(...points.map(({ x, y }) => x * outward.x + y * outward.y));
  const tolerance = Math.max(1e-7, Math.abs(maximum) * 1e-7);
  const supporting = points.filter(
    ({ x, y }) => maximum - (x * outward.x + y * outward.y) <= tolerance,
  );
  const count = Math.max(1, supporting.length);
  return {
    x: supporting.reduce((sum, point) => sum + point.x, 0) / count,
    y: supporting.reduce((sum, point) => sum + point.y, 0) / count,
  };
}

function resolveWall(
  position: { x: number; y: number },
  velocity: { x: number; y: number },
  angularVelocity: { value: number },
  points: readonly Point[],
  normal: Normal,
  penetration: number,
  momentOfInertia: number,
  isSilhouette: boolean,
): void {
  if (penetration <= 0) return;

  position.x += normal.x * penetration;
  position.y += normal.y * penetration;

  const outward = { x: -normal.x, y: -normal.y };
  const contact = isSilhouette ? supportVertices(points, outward) : supportFace(points, outward);
  const radiansPerMs = angularVelocity.value * DEGREES_TO_RADIANS;
  const contactVelocityX = velocity.x - radiansPerMs * contact.y;
  const contactVelocityY = velocity.y + radiansPerMs * contact.x;
  const normalVelocity = contactVelocityX * normal.x + contactVelocityY * normal.y;
  if (normalVelocity >= 0) return;

  // Positive angular velocity follows CSS's clockwise convention in screen coordinates.
  const torqueArm = contact.x * normal.y - contact.y * normal.x;
  const effectiveInverseMass = 1 + (torqueArm * torqueArm) / momentOfInertia;
  const impulse = (-(1 + RESTITUTION) * normalVelocity) / effectiveInverseMass;
  velocity.x += impulse * normal.x;
  velocity.y += impulse * normal.y;
  angularVelocity.value += ((torqueArm * impulse) / momentOfInertia) * RADIANS_TO_DEGREES;
}

/** Advances a card and resolves wall impacts using small, deterministic time steps. */
export function advanceBounce(
  state: BounceState,
  bounds: BounceBounds,
  card: BounceCard,
  elapsedMs: number,
): BounceState {
  const leftValue = finite(bounds.left);
  const rightValue = finite(bounds.right);
  const topValue = finite(bounds.top);
  const bottomValue = finite(bounds.bottom);
  const left = Math.min(leftValue, rightValue);
  const right = Math.max(leftValue, rightValue);
  const top = Math.min(topValue, bottomValue);
  const bottom = Math.max(topValue, bottomValue);
  const width = Math.max(0, finite(card.width));
  const height = Math.max(0, finite(card.height));
  const center = normalizedCenter(card);
  const silhouette = silhouettePoints(card, width, height, center);
  const position = { x: finite(state.x), y: finite(state.y) };
  const velocity = { x: finite(state.vx), y: finite(state.vy) };
  const angularVelocity = { value: card.rotationLocked ? 0 : finite(state.angularVelocity) };
  let rotation = finite(state.rotation);
  const duration = Math.max(0, finite(elapsedMs));
  if (duration === 0)
    return {
      ...position,
      rotation,
      vx: velocity.x,
      vy: velocity.y,
      angularVelocity: angularVelocity.value,
    };

  const defaultInertia =
    (width * width + height * height) / 12 +
    ((0.5 - center.x) * width) ** 2 +
    ((0.5 - center.y) * height) ** 2;
  const momentOfInertia = card.rotationLocked
    ? Number.POSITIVE_INFINITY
    : Math.max(finite(card.inertia ?? defaultInertia, defaultInertia), 1);
  const stepCount = Math.ceil(duration / MAX_STEP_MS);
  const stepMs = duration / stepCount;
  for (let step = 0; step < stepCount; step += 1) {
    position.x += velocity.x * stepMs;
    position.y += velocity.y * stepMs;
    rotation += angularVelocity.value * stepMs;

    // Recheck the rectangle after each correction so corner impacts resolve cleanly.
    for (let pass = 0; pass < 4; pass += 1) {
      const points = silhouette
        ? rotatePoints(silhouette, rotation)
        : corners(width, height, rotation, center);
      const minimumX = Math.min(...points.map(({ x }) => x));
      const maximumX = Math.max(...points.map(({ x }) => x));
      const minimumY = Math.min(...points.map(({ y }) => y));
      const maximumY = Math.max(...points.map(({ y }) => y));
      let collided = false;

      if (maximumX - minimumX >= right - left) {
        const centered = (left + right - minimumX - maximumX) / 2;
        if (position.x !== centered || velocity.x !== 0) collided = true;
        position.x = centered;
        velocity.x = 0;
      } else if (position.x + minimumX < left) {
        resolveWall(
          position,
          velocity,
          angularVelocity,
          points,
          { x: 1, y: 0 },
          left - (position.x + minimumX),
          momentOfInertia,
          silhouette !== null,
        );
        collided = true;
      } else if (position.x + maximumX > right) {
        resolveWall(
          position,
          velocity,
          angularVelocity,
          points,
          { x: -1, y: 0 },
          position.x + maximumX - right,
          momentOfInertia,
          silhouette !== null,
        );
        collided = true;
      }

      if (maximumY - minimumY >= bottom - top) {
        const centered = (top + bottom - minimumY - maximumY) / 2;
        if (position.y !== centered || velocity.y !== 0) collided = true;
        position.y = centered;
        velocity.y = 0;
      } else if (position.y + minimumY < top) {
        resolveWall(
          position,
          velocity,
          angularVelocity,
          points,
          { x: 0, y: 1 },
          top - (position.y + minimumY),
          momentOfInertia,
          silhouette !== null,
        );
        collided = true;
      } else if (position.y + maximumY > bottom) {
        resolveWall(
          position,
          velocity,
          angularVelocity,
          points,
          { x: 0, y: -1 },
          position.y + maximumY - bottom,
          momentOfInertia,
          silhouette !== null,
        );
        collided = true;
      }

      if (!collided) break;
    }
  }

  return {
    x: position.x,
    y: position.y,
    rotation,
    vx: velocity.x,
    vy: velocity.y,
    angularVelocity: angularVelocity.value,
  };
}
