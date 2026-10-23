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

export type BounceCard = Readonly<{ width: number; height: number }>;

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

function corners(width: number, height: number, rotation: number): readonly Point[] {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const radians = rotation * DEGREES_TO_RADIANS;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return [
    { x: -halfWidth, y: -halfHeight },
    { x: halfWidth, y: -halfHeight },
    { x: halfWidth, y: halfHeight },
    { x: -halfWidth, y: halfHeight },
  ].map(({ x, y }) => ({ x: x * cosine - y * sine, y: x * sine + y * cosine }));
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

function resolveWall(
  position: { x: number; y: number },
  velocity: { x: number; y: number },
  angularVelocity: { value: number },
  points: readonly Point[],
  normal: Normal,
  penetration: number,
  momentOfInertia: number,
): void {
  if (penetration <= 0) return;

  position.x += normal.x * penetration;
  position.y += normal.y * penetration;

  const contact = supportFace(points, { x: -normal.x, y: -normal.y });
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
  const position = { x: finite(state.x), y: finite(state.y) };
  const velocity = { x: finite(state.vx), y: finite(state.vy) };
  const angularVelocity = { value: finite(state.angularVelocity) };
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

  const momentOfInertia = Math.max((width * width + height * height) / 12, 1);
  const stepCount = Math.ceil(duration / MAX_STEP_MS);
  const stepMs = duration / stepCount;
  for (let step = 0; step < stepCount; step += 1) {
    position.x += velocity.x * stepMs;
    position.y += velocity.y * stepMs;
    rotation += angularVelocity.value * stepMs;

    // Recheck the rectangle after each correction so corner impacts resolve cleanly.
    for (let pass = 0; pass < 4; pass += 1) {
      const points = corners(width, height, rotation);
      const minimumX = Math.min(...points.map(({ x }) => x));
      const maximumX = Math.max(...points.map(({ x }) => x));
      const minimumY = Math.min(...points.map(({ y }) => y));
      const maximumY = Math.max(...points.map(({ y }) => y));
      let collided = false;

      if (maximumX - minimumX >= right - left) {
        const centered = (left + right) / 2;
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
        );
        collided = true;
      }

      if (maximumY - minimumY >= bottom - top) {
        const centered = (top + bottom) / 2;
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
