import { getCardAlphaShape, type AlphaShape } from "../rendering/alpha-shape.js";
import { advanceBounce } from "./bounce.js";
import {
  resolveSurfacePlacementArea,
  surfaceExitFraction,
  unprojectPlacement,
} from "../rendering/geometry.js";
import {
  activationDistance,
  estimateReleaseVelocity,
  projectAngularImpulse,
  projectFlight,
  projectSurfaceSlide,
  type FlightProjection,
  type PointerSample,
  type SurfaceSlideProjection,
} from "./physics.js";
import {
  BASELINE_DRAG_INTERACTION_PROFILE,
  type DragController,
  type DragControllerOptions,
  type DragFeedback,
  type DragInteractionProfile,
  type DropIntent,
} from "./types.js";

type DropTarget = Readonly<{
  containerId: string;
  surface: HTMLElement;
}>;

const MAX_RESTING_ROTATION_DEGREES = 8;

type ActiveDrag = {
  pointerId: number;
  pointerType: string;
  cardId: string;
  card: HTMLElement;
  startX: number;
  startY: number;
  cardWidth: number;
  cardHeight: number;
  alphaShape?: AlphaShape | undefined;
  layerLeft: number;
  layerTop: number;
  currentX: number;
  currentY: number;
  renderedX: number;
  renderedY: number;
  renderedHeight: number;
  renderedRotation: number;
  renderedScale: number;
  motionSequence: number;
  dragging: boolean;
  samples: PointerSample[];
  layer?: HTMLElement | undefined;
  shadow?: HTMLElement | undefined;
  pickupTime: number;
  pickupScale: number;
  pickupHeight: number;
  grabOffset: Readonly<{ x: number; y: number }>;
  targetId?: string | null | undefined;
  notifiedTargetId?: string | undefined;
  abortController?: AbortController | undefined;
  commitPredecessor?: Promise<void> | undefined;
  releaseCommit?: (() => void) | undefined;
  followFrame?: number | undefined;
  baseRotation: number;
  settledRotation?: number | undefined;
};

function targetAt(document: Document, x: number, y: number): DropTarget | null {
  const targets = new Map<string, HTMLElement>();
  for (const element of document.elementsFromPoint(x, y)) {
    const container = element.closest<HTMLElement>("[data-container-id]");
    const containerId = container?.dataset.containerId;
    if (!container || !containerId) continue;
    const surface = container.querySelector<HTMLElement>(
      `[data-cards-for="${CSS.escape(containerId)}"]`,
    );
    if (surface) targets.set(containerId, surface);
  }
  if (targets.size !== 1) return null;
  const entry = targets.entries().next().value;
  return entry ? { containerId: entry[0], surface: entry[1] } : null;
}

function allDropTargets(root: HTMLElement): readonly DropTarget[] {
  const targets: DropTarget[] = [];
  for (const surface of root.querySelectorAll<HTMLElement>("[data-cards-for]")) {
    const container = surface.closest<HTMLElement>("[data-container-id]");
    const containerId = container?.dataset.containerId;
    if (containerId) targets.push({ containerId, surface });
  }
  return targets;
}

function overlapRatio(
  active: ActiveDrag,
  point: Readonly<{ x: number; y: number }>,
  target: DropTarget,
): number {
  const left = active.layerLeft + point.x - active.startX;
  const top = active.layerTop + point.y - active.startY;
  const card = {
    left,
    top,
    right: left + active.cardWidth,
    bottom: top + active.cardHeight,
  };
  const surface = target.surface.getBoundingClientRect();
  const width = Math.max(
    0,
    Math.min(card.right, surface.right) - Math.max(card.left, surface.left),
  );
  const height = Math.max(
    0,
    Math.min(card.bottom, surface.bottom) - Math.max(card.top, surface.top),
  );
  const area = active.cardWidth * active.cardHeight;
  return area > 0 ? (width * height) / area : 0;
}

function resolveRestingTarget(
  root: HTMLElement,
  active: ActiveDrag,
  point: Readonly<{ x: number; y: number }>,
  releasePoint: Readonly<{ x: number; y: number }>,
): Readonly<{ target: DropTarget; overlap: number }> | null {
  const targets = allDropTargets(root);
  let majority: Readonly<{ target: DropTarget; overlap: number }> | null = null;
  let ambiguous = false;
  for (const target of targets) {
    const overlap = overlapRatio(active, point, target);
    if (overlap <= 0.5) continue;
    if (!majority || overlap > majority.overlap + 0.0001) {
      majority = { target, overlap };
      ambiguous = false;
    } else if (Math.abs(overlap - majority.overlap) <= 0.0001) ambiguous = true;
  }
  if (majority && !ambiguous) return majority;
  // An overshoot returns to the last field crossed, even when the off-screen
  // endpoint happens to be closer to a different field.
  const centerOffset = {
    x: active.layerLeft + active.cardWidth / 2 - active.startX,
    y: active.layerTop + active.cardHeight / 2 - active.startY,
  };
  let crossed: Readonly<{ target: DropTarget; fraction: number }> | null = null;
  if (Math.hypot(point.x - releasePoint.x, point.y - releasePoint.y) > 0.5) {
    for (const target of targets) {
      const bounds = target.surface.getBoundingClientRect();
      const fraction = surfaceExitFraction(
        { x: releasePoint.x + centerOffset.x, y: releasePoint.y + centerOffset.y },
        { x: point.x + centerOffset.x, y: point.y + centerOffset.y },
        bounds,
      );
      if (fraction !== null && (!crossed || fraction > crossed.fraction))
        crossed = { target, fraction };
    }
  }
  if (crossed)
    return { target: crossed.target, overlap: overlapRatio(active, point, crossed.target) };
  let nearest: Readonly<{ target: DropTarget; overlap: number; distance: number }> | null = null;
  for (const target of targets) {
    const corrected = clampPointerToTarget(active, target, point);
    const distance = Math.hypot(corrected.x - point.x, corrected.y - point.y);
    const overlap = overlapRatio(active, point, target);
    if (!nearest || distance < nearest.distance) nearest = { target, overlap, distance };
  }
  return nearest ? { target: nearest.target, overlap: nearest.overlap } : null;
}

function dropIntent(active: ActiveDrag, target: DropTarget): DropIntent {
  const bounds = target.surface.getBoundingClientRect();
  const area = resolveSurfacePlacementArea(target.surface, {
    width: active.cardWidth,
    height: active.cardHeight,
  });
  const left = active.layerLeft + active.currentX - active.startX;
  const top = active.layerTop + active.currentY - active.startY;
  const logical = unprojectPlacement(
    left - bounds.left - area.left,
    top - bounds.top - area.top,
    area,
    { width: active.cardWidth, height: active.cardHeight },
  );
  return {
    cardId: active.cardId,
    containerId: target.containerId,
    x: logical.x,
    y: logical.y,
    rotation: active.settledRotation ?? active.baseRotation,
  };
}

function createLayer(document: Document, active: ActiveDrag): HTMLElement {
  const layer = active.card.cloneNode(true) as HTMLElement;
  layer.removeAttribute("id");
  layer.removeAttribute("data-card-id");
  layer.removeAttribute("aria-describedby");
  layer.tabIndex = -1;
  layer.dataset.dragLayerFor = active.cardId;
  layer.setAttribute("aria-hidden", "true");
  layer.classList.add("table-drag-layer");
  layer.style.left = `${active.layerLeft}px`;
  layer.style.top = `${active.layerTop}px`;
  layer.style.width = `${active.cardWidth}px`;
  layer.style.height = `${active.cardHeight}px`;
  layer.style.zIndex = `calc(var(--layer-lifted-card) + ${active.motionSequence * 2})`;
  layer.style.boxShadow = active.alphaShape ? "none" : "var(--elevation-resting)";
  const shadow = document.createElement("div");
  shadow.className = "table-drag-shadow";
  shadow.setAttribute("aria-hidden", "true");
  shadow.style.left = layer.style.left;
  shadow.style.top = layer.style.top;
  shadow.style.width = layer.style.width;
  shadow.style.height = layer.style.height;
  shadow.style.borderRadius =
    document.defaultView?.getComputedStyle(active.card).borderRadius ?? "";
  shadow.style.zIndex = `calc(var(--layer-lifted-card) + ${active.motionSequence * 2 - 1})`;
  if (active.alphaShape) {
    const image = layer.querySelector(".table-card__image")?.cloneNode(true);
    if (image) shadow.append(image);
    shadow.dataset.silhouette = "true";
  }
  active.shadow = shadow;
  document.body.append(shadow, layer);
  return layer;
}

function finiteNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be non-negative`);
}

function validateProfile(profile: DragInteractionProfile): void {
  for (const [pointer, distance] of Object.entries(profile.activationDistance))
    finiteNonNegative(distance, `${pointer} activation distance`);
  finiteNonNegative(profile.inertia.sampleWindowMs, "velocity sample window");
  finiteNonNegative(profile.inertia.minimumReleaseVelocity, "minimum release velocity");
  finiteNonNegative(profile.inertia.maximumReleaseVelocity, "maximum release velocity");
  finiteNonNegative(profile.inertia.airDragPerSecond, "air drag");
  finiteNonNegative(profile.inertia.minimumFlightDurationMs, "minimum flight duration");
  finiteNonNegative(profile.inertia.maximumFlightDurationMs, "maximum flight duration");
  finiteNonNegative(profile.inertia.maximumFlightDistance, "maximum flight distance");
  for (const [name, value] of Object.entries(profile.material)) finiteNonNegative(value, name);
  finiteNonNegative(profile.correction.landingHoldMs, "landing hold");
  finiteNonNegative(profile.correction.speed, "correction speed");
  finiteNonNegative(profile.correction.minimumDurationMs, "minimum correction duration");
  finiteNonNegative(profile.correction.maximumDurationMs, "maximum correction duration");
}

function transformFor(
  active: ActiveDrag,
  x: number,
  y: number,
  rotation: number,
  scale = 1,
): string {
  return `translate3d(${x - active.startX}px, ${y - active.startY}px, 0) rotate(${rotation}deg) scale(${scale})`;
}

function readRotation(card: HTMLElement): number {
  const value =
    card.style.getPropertyValue("--card-rotation") ||
    card.ownerDocument.defaultView?.getComputedStyle(card).getPropertyValue("--card-rotation") ||
    "0";
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function equivalentRestingRotation(rotation: number): number {
  // Commit an equivalent angle accepted by the session without animating away complete turns.
  if (rotation >= -180 && rotation < 180) return rotation;
  return ((((rotation + 180) % 360) + 360) % 360) - 180;
}

function randomRotationUnit(cardId: string, sequence: number, salt = 0): number {
  let hash = (sequence ^ salt) | 0;
  for (let index = 0; index < cardId.length; index += 1)
    hash = Math.imul(hash ^ (cardId.charCodeAt(index) || 0), 16777619);
  return ((hash >>> 0) % 10001) / 10000;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function clampPointerToTarget(
  active: ActiveDrag,
  target: DropTarget,
  point: Readonly<{ x: number; y: number }>,
): Readonly<{ x: number; y: number }> {
  const bounds = target.surface.getBoundingClientRect();
  const area = resolveSurfacePlacementArea(target.surface, {
    width: active.cardWidth,
    height: active.cardHeight,
  });
  return {
    x: clamp(
      point.x,
      active.startX + bounds.left + area.left - active.layerLeft,
      active.startX + bounds.left + area.left + area.width - active.cardWidth - active.layerLeft,
    ),
    y: clamp(
      point.y,
      active.startY + bounds.top + area.top - active.layerTop,
      active.startY + bounds.top + area.top + area.height - active.cardHeight - active.layerTop,
    ),
  };
}

class PointerDragController implements DragController {
  readonly #options: Readonly<{
    document: Document;
    root: HTMLElement;
    onDrop: DragControllerOptions["onDrop"];
    feedbackThrottleMs: number;
    autoScrollEdge: number;
    autoScrollStep: number;
    profile?: DragControllerOptions["profile"];
    legacyThreshold?: number | undefined;
    feedback?: DragControllerOptions["feedback"];
    canStart?: DragControllerOptions["canStart"];
    onActiveChange?: DragControllerOptions["onActiveChange"];
  }>;
  readonly #activeByPointer = new Map<number, ActiveDrag>();
  readonly #activeByCard = new Map<string, ActiveDrag>();
  #disposed = false;
  readonly #finishing = new Map<string, ActiveDrag>();
  #lastFeedbackAt = Number.NEGATIVE_INFINITY;
  #scrollFrame = 0;
  #dropSequence = 0;
  #motionSequence = 0;
  #commitTail: Promise<void> = Promise.resolve();
  #reportedActive = false;
  readonly #suppressedClicks = new Map<string, number>();

  constructor(options: DragControllerOptions) {
    this.#options = {
      ...options,
      profile: options.profile,
      legacyThreshold: options.threshold,
      feedbackThrottleMs: options.feedbackThrottleMs ?? 50,
      autoScrollEdge: options.autoScrollEdge ?? 48,
      autoScrollStep: options.autoScrollStep ?? 8,
    };
    validateProfile(this.#profile());
    if (options.threshold !== undefined)
      finiteNonNegative(options.threshold, "legacy drag threshold");
    finiteNonNegative(this.#options.feedbackThrottleMs, "feedback throttle");
    finiteNonNegative(this.#options.autoScrollEdge, "auto-scroll edge");
    finiteNonNegative(this.#options.autoScrollStep, "auto-scroll step");
    // Released layers live above the table in body, including outside its bounds.
    options.document.addEventListener("pointerdown", this.#onPointerDown);
    options.document.addEventListener("touchstart", this.#onTouchStart, { passive: false });
    options.document.addEventListener("pointermove", this.#onPointerMove, { passive: false });
    options.document.addEventListener("pointerup", this.#onPointerUp);
    options.document.addEventListener("pointercancel", this.#onPointerCancel);
    options.document.addEventListener("lostpointercapture", this.#onLostPointerCapture);
    options.document.addEventListener("dragstart", this.#onNativeDragStart);
    options.document.addEventListener("selectstart", this.#onSelectStart);
    options.document.addEventListener("contextmenu", this.#onContextMenu);
    options.document.addEventListener("click", this.#onClick, { capture: true });
    options.document.addEventListener("visibilitychange", this.#onVisibilityChange);
    options.document.defaultView?.addEventListener("blur", this.#onWindowBlur);
    options.document.defaultView?.addEventListener("resize", this.#onGeometryChange);
    options.document.defaultView?.addEventListener("orientationchange", this.#onGeometryChange);
  }

  get active(): boolean {
    return this.#activeByPointer.size > 0 || this.#finishing.size > 0;
  }

  #reportActivity(): void {
    const active = this.active;
    if (active === this.#reportedActive) return;
    this.#reportedActive = active;
    try {
      this.#options.onActiveChange?.(active);
    } catch {
      // Optional UI synchronization must not break pointer or motion cleanup.
    }
  }

  #profile(): DragInteractionProfile {
    const configured = this.#options?.profile;
    const profile =
      typeof configured === "function"
        ? configured()
        : (configured ?? BASELINE_DRAG_INTERACTION_PROFILE);
    const threshold = this.#options?.legacyThreshold;
    if (threshold === undefined) return profile;
    return {
      ...profile,
      activationDistance: { touch: threshold, mouse: threshold, pen: threshold },
    };
  }

  #notify(feedback: DragFeedback, force = false): boolean {
    const now = performance.now();
    const throttledTarget =
      feedback.type === "drop_target_changed" && feedback.containerId !== null;
    if (!force && throttledTarget && now - this.#lastFeedbackAt < this.#options.feedbackThrottleMs)
      return false;
    if (!force && throttledTarget) this.#lastFeedbackAt = now;
    try {
      this.#options.feedback?.notify(feedback);
    } catch {
      // Optional feedback must never break pointer cleanup or a valid drop.
    }
    return true;
  }

  #cardAtPointer(event: PointerEvent): HTMLElement | null {
    const element = this.#options.document.elementFromPoint(event.clientX, event.clientY);
    const layer = element?.closest<HTMLElement>("[data-drag-layer-for]");
    if (layer) return this.#finishing.get(layer.dataset.dragLayerFor ?? "")?.card ?? null;
    const card = element?.closest<HTMLElement>("[data-card-id]");
    return card && this.#options.root.contains(card) ? card : null;
  }

  #recordEvent(active: ActiveDrag, event: PointerEvent): void {
    let events: readonly PointerEvent[] = [event];
    try {
      const coalesced = event.getCoalescedEvents?.();
      if (coalesced?.length) events = coalesced;
    } catch {
      // Some WebViews expose the method without supporting it for synthetic events.
    }
    for (const sample of events) {
      const previous = active.samples.at(-1);
      const rawTime = Number.isFinite(sample.timeStamp) ? sample.timeStamp : performance.now();
      const time = previous ? Math.max(previous.time + 0.001, rawTime) : rawTime;
      active.currentX = sample.clientX;
      active.currentY = sample.clientY;
      active.samples.push({ x: sample.clientX, y: sample.clientY, time });
    }
    const cutoff = (active.samples.at(-1)?.time ?? 0) - 300;
    while (active.samples.length > 2 && (active.samples[1]?.time ?? cutoff) < cutoff)
      active.samples.shift();
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    if (
      this.#disposed ||
      this.#activeByPointer.has(event.pointerId) ||
      (!event.isPrimary && event.pointerType !== "touch") ||
      (event.button !== 0 && event.button !== -1)
    )
      return;
    const card = this.#cardAtPointer(event);
    const cardId = card?.dataset.cardId;
    if (!card || !cardId || !this.#options.root.contains(card)) return;
    if (this.#activeByCard.has(cardId)) return;
    if (this.#options.canStart && !this.#options.canStart(cardId)) return;
    if (event.pointerType === "touch") {
      event.preventDefault();
      const focused = this.#options.document.activeElement;
      if (focused instanceof HTMLElement && focused.matches("[data-card-id]")) focused.blur();
    }
    const interrupted = this.#finishing.get(cardId);
    if (interrupted?.layer) {
      this.#resumeDrag(interrupted, event);
      return;
    }
    const origin = card.getBoundingClientRect();
    const cardWidth = card.offsetWidth || origin.width;
    const cardHeight = card.offsetHeight || origin.height;
    const centerX = origin.left + origin.width / 2;
    const centerY = origin.top + origin.height / 2;
    const baseRotation = readRotation(card);
    const active: ActiveDrag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      cardId,
      card,
      startX: event.clientX,
      startY: event.clientY,
      cardWidth,
      cardHeight,
      alphaShape: getCardAlphaShape(card),
      layerLeft: centerX - cardWidth / 2,
      layerTop: centerY - cardHeight / 2,
      currentX: event.clientX,
      currentY: event.clientY,
      renderedX: event.clientX,
      renderedY: event.clientY,
      renderedHeight: 0,
      renderedRotation: 0,
      renderedScale: 1,
      motionSequence: ++this.#motionSequence,
      dragging: false,
      samples: [],
      baseRotation,
      pickupTime: performance.now(),
      pickupScale: 1,
      pickupHeight: 0,
      grabOffset: { x: event.clientX - centerX, y: event.clientY - centerY },
    };
    card.dataset.shapeLocked = "true";
    this.#recordEvent(active, event);
    this.#activeByPointer.set(active.pointerId, active);
    this.#activeByCard.set(active.cardId, active);
    if (this.#activeByPointer.size > 1) this.#stopAutoScroll();
    this.#reportActivity();
    try {
      card.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events and already-cancelled pointers may not be capturable.
    }
    if (event.pointerType === "touch") {
      this.#pickup(active);
      this.#moveLayer(active);
    }
  };

  #resumeDrag(previous: ActiveDrag, event: PointerEvent): void {
    const layer = previous.layer;
    if (!layer) return;
    this.#finishing.delete(previous.cardId);
    previous.abortController?.abort();
    previous.releaseCommit?.();
    previous.releaseCommit = undefined;
    const layerLeft = previous.layerLeft + previous.renderedX - previous.startX;
    const layerTop = previous.layerTop + previous.renderedY - previous.startY;
    const active: ActiveDrag = {
      ...previous,
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX - previous.renderedX + previous.startX,
      startY: event.clientY - previous.renderedY + previous.startY,
      currentX: event.clientX,
      currentY: event.clientY,
      renderedX: event.clientX,
      renderedY: event.clientY,
      // Keep the layout origin fixed; rebasing it would round to layout pixels.
      layerLeft: previous.layerLeft,
      layerTop: previous.layerTop,
      baseRotation: previous.renderedRotation,
      settledRotation: undefined,
      abortController: undefined,
      commitPredecessor: undefined,
      releaseCommit: undefined,
      followFrame: undefined,
      samples: [],
      motionSequence: ++this.#motionSequence,
      dragging: true,
      pickupTime: performance.now(),
      pickupScale: previous.renderedScale,
      pickupHeight: previous.renderedHeight,
      grabOffset: {
        x: event.clientX - (layerLeft + previous.cardWidth / 2),
        y: event.clientY - (layerTop + previous.cardHeight / 2),
      },
    };
    layer.style.zIndex = `calc(var(--layer-lifted-card) + ${active.motionSequence * 2})`;
    if (active.shadow) {
      active.shadow.style.zIndex = `calc(var(--layer-lifted-card) + ${active.motionSequence * 2 - 1})`;
    }
    this.#recordEvent(active, event);
    this.#activeByPointer.set(active.pointerId, active);
    this.#activeByCard.set(active.cardId, active);
    if (this.#activeByPointer.size > 1) this.#stopAutoScroll();
    this.#setLayerPose(
      active,
      event.clientX,
      event.clientY,
      active.pickupHeight,
      active.baseRotation,
      "held",
      active.pickupScale,
    );
    this.#suppressedClicks.set(active.cardId, Number.POSITIVE_INFINITY);
    event.preventDefault();
    try {
      active.card.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events may not be capturable.
    }
    this.#notify({ type: "drag_started", cardId: active.cardId }, true);
    this.#moveLayer(active);
    this.#reportActivity();
  }

  #startDrag(active: ActiveDrag): void {
    active.dragging = true;
    this.#pickup(active);
  }

  #pickup(active: ActiveDrag): void {
    if (active.layer) return;
    active.layer = createLayer(this.#options.document, active);
    active.card.dataset.dragging = "true";
    active.card.setAttribute("aria-grabbed", "true");
    active.pickupTime = performance.now();
    this.#suppressedClicks.set(active.cardId, Number.POSITIVE_INFINITY);
    this.#notify({ type: "drag_started", cardId: active.cardId }, true);
    this.#setHeldPose(active, active.currentX, active.currentY);
  }

  #setLayerPose(
    active: ActiveDrag,
    x: number,
    y: number,
    height: number,
    rotation: number,
    phase: "held" | "flight" | "slide" | "hold" | "correction",
    explicitScale?: number,
  ): void {
    if (!active.layer) return;
    if (this.#profile().rotationEnabled === false) rotation = 0;
    active.renderedX = x;
    active.renderedY = y;
    active.renderedHeight = height;
    active.renderedRotation = rotation;
    const material = this.#profile().material;
    const scale = explicitScale ?? 1 + material.liftScale * height;
    active.renderedScale = scale;
    const transform = transformFor(active, x, y, rotation, scale);
    active.layer.style.transform = transform;
    active.layer.style.rotate = "none";
    active.layer.style.setProperty("--drag-rotation", String(rotation));
    if (active.shadow) {
      active.shadow.style.transform = transform;
      active.shadow.style.opacity = String(height);
    }
    active.layer.dataset.motionPhase = phase;
    active.layer.style.setProperty("--drag-height", String(height));
  }

  #setHeldPose(active: ActiveDrag, x: number, y: number): void {
    const reduced = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const progress = reduced ? 1 : clamp((performance.now() - active.pickupTime) / 80, 0, 1);
    const eased = 1 - (1 - progress) ** 2;
    const height = active.pickupHeight + (1 - active.pickupHeight) * eased;
    const scale =
      active.pickupScale + (1 + this.#profile().material.liftScale - active.pickupScale) * eased;
    // Keep the touched point anchored while the card rises around it.
    const ratio = 1 - scale / active.pickupScale;
    this.#setLayerPose(
      active,
      x + active.grabOffset.x * ratio,
      y + active.grabOffset.y * ratio,
      height,
      active.baseRotation,
      "held",
      scale,
    );
  }

  #moveLayer(active: ActiveDrag, forceDirect = false): void {
    if (!active.layer) return;
    const profile = this.#profile();
    if (forceDirect) {
      const view = this.#options.document.defaultView;
      if (active.followFrame && view) view.cancelAnimationFrame(active.followFrame);
      active.followFrame = undefined;
      this.#setHeldPose(active, active.currentX, active.currentY);
      return;
    }
    if (active.followFrame) return;
    const view = this.#options.document.defaultView;
    if (!view) {
      this.#setHeldPose(active, active.currentX, active.currentY);
      return;
    }
    const tick = (): void => {
      active.followFrame = undefined;
      if (this.#activeByPointer.get(active.pointerId) !== active || !active.layer) return;
      const ratio = 1 - active.renderedScale / active.pickupScale;
      const previousX = active.renderedX - active.grabOffset.x * ratio;
      const previousY = active.renderedY - active.grabOffset.y * ratio;
      const x =
        profile.followMode === "direct"
          ? active.currentX
          : previousX + (active.currentX - previousX) * 0.45;
      const y =
        profile.followMode === "direct"
          ? active.currentY
          : previousY + (active.currentY - previousY) * 0.45;
      this.#setHeldPose(active, x, y);
      if (Math.hypot(active.currentX - x, active.currentY - y) > 0.5 || active.renderedHeight < 1)
        active.followFrame = view.requestAnimationFrame(tick);
    };
    active.followFrame = view.requestAnimationFrame(tick);
  }

  #scheduleAutoScroll(): void {
    if (this.#activeByPointer.size !== 1) {
      this.#stopAutoScroll();
      return;
    }
    if (this.#scrollFrame !== 0) return;
    const view = this.#options.document.defaultView;
    if (!view) return;
    const tick = (): void => {
      this.#scrollFrame = 0;
      if (this.#activeByPointer.size !== 1) return;
      const active = this.#activeByPointer.values().next().value;
      if (!active?.dragging) return;
      const edge = Math.min(this.#options.autoScrollEdge, view.innerHeight / 3);
      const direction =
        active.currentY <= edge ? -1 : active.currentY >= view.innerHeight - edge ? 1 : 0;
      if (direction === 0) return;
      view.scrollBy(0, direction * this.#options.autoScrollStep);
      this.#scrollFrame = view.requestAnimationFrame(tick);
    };
    this.#scrollFrame = view.requestAnimationFrame(tick);
  }

  #stopAutoScroll(): void {
    const view = this.#options.document.defaultView;
    if (this.#scrollFrame !== 0 && view) view.cancelAnimationFrame(this.#scrollFrame);
    this.#scrollFrame = 0;
  }

  #updateTarget(active: ActiveDrag, target: DropTarget | null, force = false): void {
    const targetId = target?.containerId ?? null;
    if (!force && targetId === active.targetId) return;
    active.targetId = targetId;
    const notified = this.#notify(
      { type: "drop_target_changed", cardId: active.cardId, containerId: targetId },
      force,
    );
    if (notified && targetId) active.notifiedTargetId = targetId;
  }

  readonly #onPointerMove = (event: PointerEvent): void => {
    const active = this.#activeByPointer.get(event.pointerId);
    if (!active) return;
    this.#recordEvent(active, event);
    if (!active.dragging) {
      const distance = Math.hypot(active.currentX - active.startX, active.currentY - active.startY);
      if (distance < activationDistance(this.#profile(), active.pointerType)) {
        if (active.layer) {
          event.preventDefault();
          this.#moveLayer(active);
        }
        return;
      }
      this.#startDrag(active);
    }
    event.preventDefault();
    this.#moveLayer(active);
    this.#scheduleAutoScroll();
    this.#updateTarget(active, targetAt(this.#options.document, active.currentX, active.currentY));
  };

  #releaseCapture(active: ActiveDrag): void {
    const owner = this.#activeByPointer.get(active.pointerId);
    if (owner && owner !== active) return;
    delete active.card.dataset.shapeLocked;
    try {
      if (active.card.hasPointerCapture(active.pointerId))
        active.card.releasePointerCapture(active.pointerId);
    } catch {
      // Capture may already have been released by the browser.
    }
  }

  #clearCardSelection(active: ActiveDrag): void {
    const selection = this.#options.document.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const anchor = selection.anchorNode;
    const focus = selection.focusNode;
    if ((anchor && active.card.contains(anchor)) || (focus && active.card.contains(focus)))
      selection.removeAllRanges();
  }

  #cleanup(active: ActiveDrag, committed = false): void {
    const view = this.#options.document.defaultView;
    if (active.followFrame && view) view.cancelAnimationFrame(active.followFrame);
    active.followFrame = undefined;
    if (committed) active.card.dataset.dragHandoff = "true";
    active.layer?.remove();
    active.shadow?.remove();
    delete active.card.dataset.dragging;
    active.card.removeAttribute("aria-grabbed");
    this.#clearCardSelection(active);
    this.#releaseCapture(active);
    if (committed && view) {
      view.requestAnimationFrame(() => {
        view.requestAnimationFrame(() => {
          delete active.card.dataset.dragHandoff;
        });
      });
    } else delete active.card.dataset.dragHandoff;
  }

  async #animatePose(
    active: ActiveDrag,
    end: Readonly<{ x: number; y: number }>,
    durationMs: number,
    signal: AbortSignal,
    options: Readonly<{
      height: number;
      rotation: number;
      phase: "flight" | "slide" | "correction";
      scale?: number;
      easing?: (progress: number) => number;
    }>,
  ): Promise<void> {
    const view = this.#options.document.defaultView;
    if (!active.layer || !view || durationMs <= 0) {
      this.#setLayerPose(
        active,
        end.x,
        end.y,
        options.height,
        options.rotation,
        options.phase,
        options.scale,
      );
      return;
    }
    const start = {
      x: active.renderedX,
      y: active.renderedY,
      height: active.renderedHeight,
      rotation: active.renderedRotation,
      scale: active.renderedScale,
    };
    const ease = options.easing ?? ((progress: number) => 1 - (1 - progress) ** 3);
    await new Promise<void>((resolve) => {
      const started = performance.now();
      let frame = 0;
      const finish = (): void => {
        signal.removeEventListener("abort", cancel);
        if (frame) view.cancelAnimationFrame(frame);
        resolve();
      };
      const cancel = (): void => finish();
      const tick = (now: number): void => {
        if (signal.aborted) {
          finish();
          return;
        }
        const raw = Math.min(1, Math.max(0, (now - started) / durationMs));
        const progress = ease(raw);
        this.#setLayerPose(
          active,
          start.x + (end.x - start.x) * progress,
          start.y + (end.y - start.y) * progress,
          start.height + (options.height - start.height) * raw,
          start.rotation + (options.rotation - start.rotation) * progress,
          options.phase,
          options.scale === undefined
            ? undefined
            : start.scale + (options.scale - start.scale) * progress,
        );
        if (raw >= 1) {
          finish();
          return;
        }
        frame = view.requestAnimationFrame(tick);
      };
      signal.addEventListener("abort", cancel, { once: true });
      frame = view.requestAnimationFrame(tick);
    });
  }

  async #animateBounce(
    active: ActiveDrag,
    velocity: Readonly<{ x: number; y: number; speed: number }>,
    flightDuration: number,
    angularVelocity: number,
    signal: AbortSignal,
  ): Promise<void> {
    const view = this.#options.document.defaultView;
    if (!view || signal.aborted) return;
    const profile = this.#profile();
    const world = (
      this.#options.root.querySelector<HTMLElement>(".tabletop") ?? this.#options.root
    ).getBoundingClientRect();
    const bounds = {
      left: Math.max(0, world.left),
      top: Math.max(0, world.top),
      right: Math.min(view.innerWidth, world.right),
      bottom: Math.min(view.innerHeight, world.bottom),
    };
    const offsetX = active.layerLeft + active.cardWidth / 2 - active.startX;
    const offsetY = active.layerTop + active.cardHeight / 2 - active.startY;
    const ratio = Math.min(
      1,
      profile.inertia.maximumReleaseVelocity / Math.max(velocity.speed, 0.001),
    );
    const shape = active.alphaShape;
    const center = shape?.center ?? { x: 0.5, y: 0.5 };
    const centerOffset = (rotation: number, scale: number) => {
      const angle = (rotation * Math.PI) / 180;
      const x = (center.x - 0.5) * active.cardWidth * scale;
      const y = (center.y - 0.5) * active.cardHeight * scale;
      return {
        x: x * Math.cos(angle) - y * Math.sin(angle),
        y: x * Math.sin(angle) + y * Math.cos(angle),
      };
    };
    const initialCenter = centerOffset(active.renderedRotation, active.renderedScale);
    let state = {
      x: active.renderedX + offsetX + initialCenter.x,
      y: active.renderedY + offsetY + initialCenter.y,
      rotation: active.renderedRotation,
      vx: velocity.x * ratio,
      vy: velocity.y * ratio,
      angularVelocity,
    };
    const height = active.renderedHeight;
    const duration = flightDuration + profile.material.maximumSlideDurationMs;
    let elapsed = 0;
    let landed = false;
    await new Promise<void>((resolve) => {
      let frame = 0;
      let previous = performance.now();
      const finish = (): void => {
        signal.removeEventListener("abort", finish);
        if (frame) view.cancelAnimationFrame(frame);
        resolve();
      };
      const tick = (now: number): void => {
        if (signal.aborted) {
          finish();
          return;
        }
        const next = Math.min(duration, elapsed + Math.max(0, now - previous));
        previous = now;
        // Fixed small steps keep damping, wall impulses and landing frame-rate independent.
        while (elapsed < next) {
          const dt = Math.min(
            4,
            next - elapsed,
            elapsed < flightDuration ? flightDuration - elapsed : 4,
          );
          const airborne = elapsed < flightDuration;
          const speed = Math.hypot(state.vx, state.vy);
          const decay = airborne
            ? Math.exp((-profile.inertia.airDragPerSecond * dt) / 1000)
            : Math.max(0, speed - profile.material.surfaceFriction * dt) / Math.max(speed, 0.001);
          const scale =
            1 +
            profile.material.liftScale *
              height *
              Math.max(0, 1 - elapsed / Math.max(1, flightDuration));
          state = advanceBounce(
            state,
            bounds,
            {
              rotationLocked: profile.rotationEnabled === false,
              width: active.cardWidth * scale,
              height: active.cardHeight * scale,
              ...(shape
                ? {
                    contour: shape.contour,
                    center,
                    inertia:
                      (shape.variance.x * active.cardWidth ** 2 +
                        shape.variance.y * active.cardHeight ** 2) *
                      scale ** 2,
                  }
                : {}),
            },
            dt,
          );
          state = {
            ...state,
            vx: state.vx * decay,
            vy: state.vy * decay,
            angularVelocity: state.angularVelocity * Math.exp(-0.012 * dt),
          };
          elapsed += dt;
          if (!landed && elapsed >= flightDuration) {
            landed = true;
            this.#notify(
              {
                type: "card_landed",
                cardId: active.cardId,
                impact: clamp(Math.hypot(state.vx, state.vy) / 2, 0, 1),
              },
              true,
            );
            state = {
              ...state,
              vx: state.vx * profile.material.surfaceVelocityTransfer,
              vy: state.vy * profile.material.surfaceVelocityTransfer,
            };
          }
        }
        const currentHeight = height * Math.max(0, 1 - elapsed / Math.max(1, flightDuration));
        const offset = centerOffset(state.rotation, 1 + profile.material.liftScale * currentHeight);
        this.#setLayerPose(
          active,
          state.x - offsetX - offset.x,
          state.y - offsetY - offset.y,
          height * Math.max(0, 1 - elapsed / Math.max(1, flightDuration)),
          state.rotation,
          elapsed < flightDuration ? "flight" : "slide",
        );
        if (elapsed >= duration) {
          finish();
          return;
        }
        frame = view.requestAnimationFrame(tick);
      };
      signal.addEventListener("abort", finish, { once: true });
      frame = view.requestAnimationFrame(tick);
    });
  }

  async #animateRelease(
    active: ActiveDrag,
    flight: FlightProjection,
    slide: SurfaceSlideProjection,
    flightDurationMs: number,
    finalRotation: number,
    angularDampingPerMs: number,
    signal: AbortSignal,
  ): Promise<void> {
    const view = this.#options.document.defaultView;
    const slideDurationMs = slide.distance >= 0.5 ? slide.durationMs : 0;
    const totalDurationMs = flightDurationMs + slideDurationMs;
    const start = {
      x: active.renderedX,
      y: active.renderedY,
      height: active.renderedHeight,
      rotation: active.renderedRotation,
    };
    let landed = false;
    const notifyLanding = (): void => {
      if (landed) return;
      landed = true;
      this.#notify(
        {
          type: "card_landed",
          cardId: active.cardId,
          impact: clamp(flight.endVelocity.speed / 2, 0, 1),
        },
        true,
      );
    };
    if (!active.layer || !view || totalDurationMs <= 0) {
      this.#setLayerPose(
        active,
        slideDurationMs > 0 ? slide.x : flight.x,
        slideDurationMs > 0 ? slide.y : flight.y,
        0,
        finalRotation,
        slideDurationMs > 0 ? "slide" : "flight",
      );
      notifyLanding();
      return;
    }
    const flightDrag = this.#profile().inertia.airDragPerSecond * (flightDurationMs / 1000);
    const flightEase = (progress: number): number =>
      flightDrag > 0
        ? (1 - Math.exp(-flightDrag * progress)) / (1 - Math.exp(-flightDrag))
        : progress;
    await new Promise<void>((resolve) => {
      const started = performance.now();
      let frame = 0;
      const finish = (): void => {
        signal.removeEventListener("abort", cancel);
        if (frame) view.cancelAnimationFrame(frame);
        resolve();
      };
      const cancel = (): void => finish();
      const tick = (now: number): void => {
        if (signal.aborted) {
          finish();
          return;
        }
        const elapsed = Math.min(totalDurationMs, Math.max(0, now - started));
        if (flightDurationMs > 0 && elapsed < flightDurationMs) {
          const raw = elapsed / flightDurationMs;
          const positionProgress = flightEase(raw);
          const rotationProgress =
            angularDampingPerMs > 0
              ? (1 - Math.exp(-angularDampingPerMs * elapsed)) /
                (1 - Math.exp(-angularDampingPerMs * flightDurationMs))
              : raw;
          this.#setLayerPose(
            active,
            start.x + (flight.x - start.x) * positionProgress,
            start.y + (flight.y - start.y) * positionProgress,
            start.height * (1 - raw),
            start.rotation + (finalRotation - start.rotation) * rotationProgress,
            "flight",
          );
        } else {
          notifyLanding();
          if (slideDurationMs > 0) {
            const slideElapsed = Math.min(slideDurationMs, elapsed - flightDurationMs);
            const slideProgress = clamp(
              (slide.initialSpeed * slideElapsed - 0.5 * slide.deceleration * slideElapsed ** 2) /
                slide.distance,
              0,
              1,
            );
            this.#setLayerPose(
              active,
              flight.x + (slide.x - flight.x) * slideProgress,
              flight.y + (slide.y - flight.y) * slideProgress,
              0,
              finalRotation,
              "slide",
            );
          } else this.#setLayerPose(active, flight.x, flight.y, 0, finalRotation, "flight");
        }
        if (elapsed >= totalDurationMs) {
          finish();
          return;
        }
        frame = view.requestAnimationFrame(tick);
      };
      signal.addEventListener("abort", cancel, { once: true });
      frame = view.requestAnimationFrame(tick);
    });
  }

  async #waitForLanding(durationMs: number, signal: AbortSignal): Promise<void> {
    if (durationMs <= 0 || signal.aborted) return;
    await new Promise<void>((resolve) => {
      const view = this.#options.document.defaultView;
      if (!view) {
        resolve();
        return;
      }
      const timer = view.setTimeout(finish, durationMs);
      function finish(): void {
        signal.removeEventListener("abort", cancel);
        view?.clearTimeout(timer);
        resolve();
      }
      function cancel(): void {
        finish();
      }
      signal.addEventListener("abort", cancel, { once: true });
    });
  }

  async #settleDrop(active: ActiveDrag, signal: AbortSignal): Promise<DropTarget | null> {
    const profile = this.#profile();
    const reduced = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const velocity = estimateReleaseVelocity(active.samples, profile.inertia.sampleWindowMs);
    const releasePoint = { x: active.renderedX, y: active.renderedY };
    const projected = reduced
      ? {
          ...releasePoint,
          distance: 0,
          durationMs: 0,
          endVelocity: { x: 0, y: 0, speed: 0 },
        }
      : projectFlight(releasePoint, velocity, profile.inertia);
    this.#dropSequence += 1;
    const directionRandomUnit = randomRotationUnit(active.cardId, this.#dropSequence);
    const magnitudeRandomUnit = randomRotationUnit(active.cardId, this.#dropSequence, 0x6d2b79f5);
    const angular = reduced
      ? { deltaDegrees: 0, initialVelocityDegreesPerMs: 0, dampingPerMs: 0 }
      : projectAngularImpulse(
          velocity,
          active.grabOffset,
          { width: active.cardWidth, height: active.cardHeight },
          profile,
          directionRandomUnit,
          magnitudeRandomUnit,
        );
    const rotationDelta =
      angular.deltaDegrees !== 0
        ? angular.deltaDegrees
        : profile.material.placementRotationJitterDegrees * (directionRandomUnit * 2 - 1);
    let rotationCandidate = active.baseRotation + rotationDelta;
    if (
      profile.rotationReturnEnabled !== false &&
      (rotationCandidate > MAX_RESTING_ROTATION_DEGREES ||
        rotationCandidate < -MAX_RESTING_ROTATION_DEGREES)
    )
      rotationCandidate = active.baseRotation - rotationDelta;
    let finalRotation =
      Math.round(
        clamp(rotationCandidate, -MAX_RESTING_ROTATION_DEGREES, MAX_RESTING_ROTATION_DEGREES) * 100,
      ) / 100;
    if (profile.rotationReturnEnabled === false) finalRotation = rotationCandidate;
    if (profile.rotationEnabled === false) finalRotation = 0;
    active.settledRotation = equivalentRestingRotation(finalRotation);
    const flightDuration = reduced
      ? 0
      : projected.distance > 0
        ? projected.durationMs
        : profile.inertia.minimumFlightDurationMs;
    const slide = reduced
      ? { ...projected, distance: 0, durationMs: 0, initialSpeed: 0, deceleration: 0 }
      : projectSurfaceSlide(projected, projected.endVelocity, profile.material);
    const bouncing = profile.boundaryMode === "bounce" && !reduced && projected.distance > 0;
    if (bouncing) {
      await this.#animateBounce(
        active,
        velocity,
        flightDuration,
        angular.initialVelocityDegreesPerMs,
        signal,
      );
      finalRotation =
        profile.rotationReturnEnabled === false
          ? active.renderedRotation
          : clamp(
              active.renderedRotation,
              -MAX_RESTING_ROTATION_DEGREES,
              MAX_RESTING_ROTATION_DEGREES,
            );
      active.settledRotation = equivalentRestingRotation(finalRotation);
      if (!signal.aborted && Math.abs(finalRotation - active.renderedRotation) > 0.01)
        await this.#animatePose(active, { x: active.renderedX, y: active.renderedY }, 120, signal, {
          height: 0,
          rotation: finalRotation,
          phase: "slide",
        });
    } else
      await this.#animateRelease(
        active,
        projected,
        slide,
        flightDuration,
        finalRotation,
        angular.dampingPerMs,
        signal,
      );
    if (signal.aborted) return null;
    const restingPoint = bouncing
      ? { x: active.renderedX, y: active.renderedY }
      : slide.distance >= 0.5
        ? slide
        : projected;
    active.currentX = restingPoint.x;
    active.currentY = restingPoint.y;

    const resolved = resolveRestingTarget(this.#options.root, active, restingPoint, releasePoint);
    const finalTarget = resolved?.target ?? null;
    const corrected = finalTarget
      ? clampPointerToTarget(active, finalTarget, restingPoint)
      : undefined;
    const correctionDistance = corrected
      ? Math.hypot(corrected.x - active.currentX, corrected.y - active.currentY)
      : 0;
    const needsCorrection = Boolean(corrected && correctionDistance >= 0.5);
    if (!reduced && needsCorrection) {
      this.#setLayerPose(active, active.currentX, active.currentY, 0, finalRotation, "hold");
      await this.#waitForLanding(profile.correction.landingHoldMs, signal);
    }
    if (signal.aborted) return null;
    if (corrected && correctionDistance >= 0.5) {
      const correctionDuration = clamp(
        correctionDistance / Math.max(0.001, profile.correction.speed),
        profile.correction.minimumDurationMs,
        profile.correction.maximumDurationMs,
      );
      await this.#animatePose(active, corrected, reduced ? 0 : correctionDuration, signal, {
        height: 0,
        rotation: finalRotation,
        phase: "correction",
        easing: (progress) => progress ** 3 * (progress * (progress * 6 - 15) + 10),
      });
      if (signal.aborted) return null;
      active.currentX = corrected.x;
      active.currentY = corrected.y;
    }
    if (finalTarget)
      this.#updateTarget(active, finalTarget, active.notifiedTargetId !== finalTarget.containerId);
    return finalTarget;
  }

  async #finish(active: ActiveDrag): Promise<void> {
    this.#finishing.set(active.cardId, active);
    this.#reportActivity();
    active.abortController = new AbortController();
    const { signal } = active.abortController;
    const predecessor = this.#commitTail;
    active.commitPredecessor = predecessor;
    const completion = new Promise<void>((resolve) => {
      active.releaseCommit = resolve;
    });
    this.#commitTail = predecessor.then(() => completion);
    let target: DropTarget | null = null;
    let accepted = false;
    try {
      target = await this.#settleDrop(active, signal);
      if (this.#finishing.get(active.cardId) !== active || signal.aborted) return;
      if (target) {
        try {
          accepted = await this.#commitDrop(active, target, signal);
        } catch {
          accepted = false;
        }
      }
      if (this.#finishing.get(active.cardId) !== active || signal.aborted) return;
      if (accepted && target)
        this.#notify(
          { type: "drop_committed", cardId: active.cardId, containerId: target.containerId },
          true,
        );
      else
        this.#notify(
          { type: "drop_rejected", cardId: active.cardId, reason: target ? "handler" : "miss" },
          true,
        );
    } finally {
      active.releaseCommit?.();
      active.releaseCommit = undefined;
      if (this.#finishing.get(active.cardId) === active) {
        this.#cleanup(active, accepted && target !== null);
        this.#finishing.delete(active.cardId);
        this.#reportActivity();
      }
    }
  }

  async #commitDrop(active: ActiveDrag, target: DropTarget, signal: AbortSignal): Promise<boolean> {
    await active.commitPredecessor;
    if (signal.aborted || this.#finishing.get(active.cardId) !== active) return false;
    return this.#options.onDrop(dropIntent(active, target), { signal });
  }

  readonly #onPointerUp = (event: PointerEvent): void => {
    const active = this.#activeByPointer.get(event.pointerId);
    if (!active) return;
    this.#recordEvent(active, event);
    this.#activeByPointer.delete(active.pointerId);
    this.#activeByCard.delete(active.cardId);
    if (!active.dragging) {
      if (active.layer) {
        event.preventDefault();
        this.#moveLayer(active, true);
        this.#suppressedClicks.set(active.cardId, performance.now() + 700);
        void this.#putBack(active);
        return;
      }
      this.#releaseCapture(active);
      this.#reportActivity();
      return;
    }
    event.preventDefault();
    this.#stopAutoScroll();
    this.#moveLayer(active, true);
    const target = targetAt(this.#options.document, active.currentX, active.currentY);
    if (target && active.notifiedTargetId !== target.containerId)
      this.#updateTarget(active, target, true);
    void this.#finish(active);
    this.#suppressedClicks.set(active.cardId, performance.now() + 700);
  };

  async #putBack(active: ActiveDrag): Promise<void> {
    this.#finishing.set(active.cardId, active);
    active.abortController = new AbortController();
    const { signal } = active.abortController;
    const reduced = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    try {
      await this.#animatePose(
        active,
        { x: active.startX, y: active.startY },
        reduced ? 0 : 100,
        signal,
        { height: 0, rotation: active.baseRotation, phase: "correction", scale: 1 },
      );
    } finally {
      if (this.#finishing.get(active.cardId) === active) {
        this.#cleanup(active);
        this.#finishing.delete(active.cardId);
        this.#reportActivity();
      }
    }
  }

  readonly #onTouchStart = (event: TouchEvent): void => {
    // Cancel native long-press/click synthesis only for cards owned by this table.
    const target = event.target;
    if (!(target instanceof Element)) return;
    const card = target.closest<HTMLElement>("[data-card-id], [data-drag-layer-for]");
    const id = card?.dataset.cardId ?? card?.dataset.dragLayerFor;
    if (id && (this.#activeByCard.has(id) || this.#finishing.has(id))) event.preventDefault();
  };

  readonly #onPointerCancel = (event: PointerEvent): void => {
    this.#cancelActive(event.pointerId);
  };

  readonly #onLostPointerCapture = (event: PointerEvent): void => {
    const active = this.#activeByPointer.get(event.pointerId);
    if (active && (event.target === active.card || event.target === this.#options.document))
      this.#cancelActive(event.pointerId);
  };

  #eventTargetsCard(event: Event): boolean {
    const target = event.target;
    return (
      target instanceof Element && Boolean(target.closest("[data-card-id], [data-drag-layer-for]"))
    );
  }

  readonly #onNativeDragStart = (event: DragEvent): void => {
    if (this.#eventTargetsCard(event)) event.preventDefault();
  };

  readonly #onSelectStart = (event: Event): void => {
    if (this.active || this.#eventTargetsCard(event)) event.preventDefault();
  };

  readonly #onContextMenu = (event: MouseEvent): void => {
    if (this.active || this.#eventTargetsCard(event)) event.preventDefault();
  };

  readonly #onClick = (event: MouseEvent): void => {
    const target = event.target;
    const cardId =
      target instanceof Element
        ? (target.closest<HTMLElement>("[data-card-id]")?.dataset.cardId ??
          target.closest<HTMLElement>("[data-drag-layer-for]")?.dataset.dragLayerFor)
        : undefined;
    if (!cardId) return;
    // Keyboard and assistive activation remain available, including after a touch.
    if (event.detail === 0) return;
    if ("pointerType" in event && event.pointerType === "touch") {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const until = this.#suppressedClicks.get(cardId);
    if (until === undefined) return;
    this.#suppressedClicks.delete(cardId);
    if (performance.now() > until) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  readonly #onVisibilityChange = (): void => {
    if (this.#options.document.visibilityState === "hidden") this.cancel();
  };

  readonly #onWindowBlur = (): void => this.cancel();
  readonly #onGeometryChange = (): void => this.cancel();

  cancel(): void {
    for (const pointerId of [...this.#activeByPointer.keys()]) this.#cancelActive(pointerId);
    for (const active of [...this.#finishing.values()]) this.#cancelFinishing(active);
    this.#stopAutoScroll();
    this.#reportActivity();
  }

  #cancelActive(pointerId: number): void {
    const active = this.#activeByPointer.get(pointerId);
    if (!active) return;
    this.#activeByPointer.delete(active.pointerId);
    this.#activeByCard.delete(active.cardId);
    this.#stopAutoScroll();
    this.#cleanup(active);
    this.#suppressedClicks.set(active.cardId, performance.now() + 700);
    if (active.dragging) this.#notify({ type: "drag_cancelled", cardId: active.cardId }, true);
    this.#reportActivity();
  }

  #cancelFinishing(active: ActiveDrag): void {
    if (this.#finishing.get(active.cardId) !== active) return;
    this.#finishing.delete(active.cardId);
    active.abortController?.abort();
    active.releaseCommit?.();
    this.#cleanup(active);
    this.#notify({ type: "drag_cancelled", cardId: active.cardId }, true);
    this.#reportActivity();
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.cancel();
    const { document } = this.#options;
    document.removeEventListener("pointerdown", this.#onPointerDown);
    document.removeEventListener("touchstart", this.#onTouchStart);
    document.removeEventListener("pointermove", this.#onPointerMove);
    document.removeEventListener("pointerup", this.#onPointerUp);
    document.removeEventListener("pointercancel", this.#onPointerCancel);
    document.removeEventListener("lostpointercapture", this.#onLostPointerCapture);
    document.removeEventListener("dragstart", this.#onNativeDragStart);
    document.removeEventListener("selectstart", this.#onSelectStart);
    document.removeEventListener("contextmenu", this.#onContextMenu);
    document.removeEventListener("click", this.#onClick, { capture: true });
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    document.defaultView?.removeEventListener("blur", this.#onWindowBlur);
    document.defaultView?.removeEventListener("resize", this.#onGeometryChange);
    document.defaultView?.removeEventListener("orientationchange", this.#onGeometryChange);
  }
}

export function createDragController(options: DragControllerOptions): DragController {
  return new PointerDragController(options);
}
