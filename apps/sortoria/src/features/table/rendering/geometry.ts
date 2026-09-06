import type { Placement } from "@sortoria/game-contracts";

export type Size = Readonly<{ width: number; height: number }>;
export type ProjectedPlacement = Readonly<{
  left: number;
  top: number;
  z: number;
}>;
export type LogicalPlacementProperties = Readonly<{
  "--logical-x": string;
  "--logical-y": string;
  "--card-rotation": string;
  zIndex: string;
}>;
export type LogicalPoint = Readonly<{ x: number; y: number }>;
export type SurfacePlacementArea = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

/** Last point on a segment inside a rectangle, as a fraction of its length. */
export function surfaceExitFraction(
  start: LogicalPoint,
  end: LogicalPoint,
  area: SurfacePlacementArea,
): number | null {
  let enter = 0;
  let exit = 1;
  for (const [origin, delta, minimum, maximum] of [
    [start.x, end.x - start.x, area.left, area.left + area.width],
    [start.y, end.y - start.y, area.top, area.top + area.height],
  ] as const) {
    if (Math.abs(delta) < 0.000001) {
      if (origin < minimum || origin > maximum) return null;
      continue;
    }
    const a = (minimum - origin) / delta;
    const b = (maximum - origin) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return null;
  }
  return exit;
}

const LOGICAL_RANGE = 10_000;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${label} must be non-negative`);
  return value;
}

export function projectPlacement(
  placement: Placement,
  container: Size,
  card: Size,
): ProjectedPlacement {
  const containerWidth = finiteNonNegative(container.width, "container width");
  const containerHeight = finiteNonNegative(container.height, "container height");
  const cardWidth = finiteNonNegative(card.width, "card width");
  const cardHeight = finiteNonNegative(card.height, "card height");
  if (
    !Number.isInteger(placement.x) ||
    placement.x < 0 ||
    placement.x > LOGICAL_RANGE ||
    !Number.isInteger(placement.y) ||
    placement.y < 0 ||
    placement.y > LOGICAL_RANGE
  )
    throw new RangeError("placement coordinates must be integer basis points");
  return {
    left: Math.round((placement.x * Math.max(0, containerWidth - cardWidth)) / LOGICAL_RANGE),
    top: Math.round((placement.y * Math.max(0, containerHeight - cardHeight)) / LOGICAL_RANGE),
    z: placement.z,
  };
}

export function logicalPlacementProperties(
  placement: Placement,
  rotation: number,
): LogicalPlacementProperties {
  projectPlacement(
    placement,
    { width: LOGICAL_RANGE, height: LOGICAL_RANGE },
    { width: 0, height: 0 },
  );
  if (!Number.isFinite(rotation)) throw new RangeError("rotation must be finite");
  if (!Number.isSafeInteger(placement.z)) throw new RangeError("z-order must be a safe integer");
  return {
    "--logical-x": String(placement.x),
    "--logical-y": String(placement.y),
    "--card-rotation": `${rotation}deg`,
    zIndex: String(placement.z),
  };
}

export function unprojectPlacement(
  left: number,
  top: number,
  container: Size,
  card: Size,
): LogicalPoint {
  const containerWidth = finiteNonNegative(container.width, "container width");
  const containerHeight = finiteNonNegative(container.height, "container height");
  const cardWidth = finiteNonNegative(card.width, "card width");
  const cardHeight = finiteNonNegative(card.height, "card height");
  if (!Number.isFinite(left) || !Number.isFinite(top))
    throw new RangeError("projected coordinates must be finite");
  const travelX = Math.max(0, containerWidth - cardWidth);
  const travelY = Math.max(0, containerHeight - cardHeight);
  return {
    x: travelX === 0 ? 0 : Math.round((clamp(left, 0, travelX) * LOGICAL_RANGE) / travelX),
    y: travelY === 0 ? 0 : Math.round((clamp(top, 0, travelY) * LOGICAL_RANGE) / travelY),
  };
}

export function resolveCssLength(element: HTMLElement, property: string): number {
  const view = element.ownerDocument.defaultView;
  if (!view) return 0;
  const value = view.getComputedStyle(element).getPropertyValue(property).trim().toLowerCase();
  const numeric = Number.parseFloat(value);
  if (!Number.isFinite(numeric)) return 0;
  if (value.endsWith("rem")) {
    const rootSize = Number.parseFloat(
      view.getComputedStyle(element.ownerDocument.documentElement).fontSize,
    );
    return Number.isFinite(rootSize) ? numeric * rootSize : 0;
  }
  if (value.endsWith("em")) {
    const fontSize = Number.parseFloat(view.getComputedStyle(element).fontSize);
    return Number.isFinite(fontSize) ? numeric * fontSize : 0;
  }
  return numeric;
}

export function resolveSurfacePlacementArea(
  surface: HTMLElement,
  card: Size,
): SurfacePlacementArea {
  const width = finiteNonNegative(surface.clientWidth, "surface width");
  const height = finiteNonNegative(surface.clientHeight, "surface height");
  const cardWidth = finiteNonNegative(card.width, "card width");
  const cardHeight = finiteNonNegative(card.height, "card height");
  const tray = surface.closest(".table-container--tray") !== null;
  if (tray) {
    const configured = Number.parseFloat(
      surface.ownerDocument.defaultView
        ?.getComputedStyle(surface)
        .getPropertyValue("--table-card-edge-overflow-ratio") ?? "",
    );
    const overflowRatio = clamp(Number.isFinite(configured) ? configured : 0.25, 0, 0.49);
    const inlineOverflow = cardWidth * overflowRatio;
    const bottomOverflow = cardHeight * overflowRatio;
    const topInset = Math.max(0, resolveCssLength(surface, "--table-tray-card-top-inset"));
    return {
      left: -inlineOverflow,
      top: topInset,
      width: width + 2 * inlineOverflow,
      height: Math.max(0, height + bottomOverflow - topInset),
    };
  }
  const inset = Math.max(0, resolveCssLength(surface, "--table-field-card-inset"));
  return {
    left: inset,
    top: inset,
    width: Math.max(0, width - 2 * inset),
    height: Math.max(0, height - 2 * inset),
  };
}
