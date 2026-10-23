export type ShapePoint = Readonly<{ x: number; y: number }>;
export type AlphaShape = Readonly<{
  width: number;
  height: number;
  mask: Uint8Array;
  path: string;
  contour: readonly ShapePoint[];
  center: ShapePoint;
  variance: ShapePoint;
}>;

function cross(a: ShapePoint, b: ShapePoint, c: ShapePoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function hull(points: ShapePoint[]): readonly ShapePoint[] {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (values: readonly ShapePoint[]): ShapePoint[] => {
    const result: ShapePoint[] = [];
    for (const point of values) {
      while (result.length >= 2) {
        const a = result.at(-2);
        const b = result.at(-1);
        if (!a || !b || cross(a, b, point) > 0) break;
        result.pop();
      }
      result.push(point);
    }
    result.pop();
    return result;
  };
  return [...half(points), ...half([...points].reverse())];
}

/** A binary mask keeps holes/disconnected islands; its convex hull suffices for flat world walls. */
export function extractAlphaShape(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 32,
): AlphaShape | null {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 256 ||
    height > 256 ||
    rgba.length !== width * height * 4
  )
    throw new RangeError("Expected an RGBA image of at most 256 × 256 pixels");
  const mask = new Uint8Array(width * height);
  const paths: string[] = [];
  const points: ShapePoint[] = [];
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  let squareX = 0;
  let squareY = 0;
  for (let y = 0; y < height; y += 1) {
    let run = -1;
    for (let x = 0; x <= width; x += 1) {
      const opaque = x < width && (rgba[(y * width + x) * 4 + 3] ?? 0) >= threshold;
      if (opaque) {
        mask[y * width + x] = 1;
        count += 1;
        const px = (x + 0.5) / width;
        const py = (y + 0.5) / height;
        sumX += px;
        sumY += py;
        squareX += px * px;
        squareY += py * py;
        if (run < 0) run = x;
      } else if (run >= 0) {
        const left = run / width;
        const right = x / width;
        const top = y / height;
        const bottom = (y + 1) / height;
        paths.push(`M${left} ${top}H${right}V${bottom}H${left}Z`);
        points.push(
          { x: left, y: top },
          { x: right, y: top },
          { x: right, y: bottom },
          { x: left, y: bottom },
        );
        run = -1;
      }
    }
  }
  if (count === 0) return null;
  const center = { x: sumX / count, y: sumY / count };
  return {
    width,
    height,
    mask,
    path: paths.join(""),
    contour: hull(points),
    center,
    variance: {
      x: Math.max(0, squareX / count - center.x ** 2) + 1 / (12 * width ** 2),
      y: Math.max(0, squareY / count - center.y ** 2) + 1 / (12 * height ** 2),
    },
  };
}

export function alphaShapeContains(shape: AlphaShape, x: number, y: number): boolean {
  return (
    x >= 0 &&
    y >= 0 &&
    x < 1 &&
    y < 1 &&
    shape.mask[Math.floor(y * shape.height) * shape.width + Math.floor(x * shape.width)] === 1
  );
}

const shapes = new WeakMap<HTMLElement, AlphaShape>();
export function setCardAlphaShape(card: HTMLElement, shape: AlphaShape): void {
  shapes.set(card, shape);
}
export function getCardAlphaShape(card: HTMLElement): AlphaShape | undefined {
  return shapes.get(card);
}
export function clearCardAlphaShape(card: HTMLElement): void {
  shapes.delete(card);
}
