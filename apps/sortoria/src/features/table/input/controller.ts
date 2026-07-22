import { resolveCssLength, unprojectPlacement } from "../rendering/geometry.js";
import {
  activationDistance,
  estimateReleaseVelocity,
  projectInertia,
  type PointerSample,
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

type ActiveDrag = {
  pointerId: number;
  pointerType: string;
  cardId: string;
  card: HTMLElement;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  origin: DOMRect;
  currentX: number;
  currentY: number;
  renderedX: number;
  renderedY: number;
  dragging: boolean;
  samples: PointerSample[];
  layer?: HTMLElement | undefined;
  targetId?: string | null | undefined;
  notifiedTargetId?: string | undefined;
  abortController?: AbortController | undefined;
  followFrame?: number | undefined;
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

function dropIntent(active: ActiveDrag, target: DropTarget): DropIntent {
  const bounds = target.surface.getBoundingClientRect();
  const safeInset = Math.max(0, resolveCssLength(target.surface, "--table-card-safe-inset"));
  const logical = unprojectPlacement(
    active.currentX - active.offsetX - bounds.left - safeInset,
    active.currentY - active.offsetY - bounds.top - safeInset,
    {
      width: Math.max(0, bounds.width - 2 * safeInset),
      height: Math.max(0, bounds.height - 2 * safeInset),
    },
    { width: active.origin.width, height: active.origin.height },
  );
  return {
    cardId: active.cardId,
    containerId: target.containerId,
    x: logical.x,
    y: logical.y,
  };
}

function createLayer(document: Document, active: ActiveDrag): HTMLElement {
  const layer = active.card.cloneNode(true) as HTMLElement;
  layer.removeAttribute("id");
  layer.removeAttribute("data-card-id");
  layer.removeAttribute("aria-describedby");
  layer.dataset.dragLayerFor = active.cardId;
  layer.setAttribute("aria-hidden", "true");
  layer.classList.add("table-drag-layer");
  layer.style.left = `${active.origin.left}px`;
  layer.style.top = `${active.origin.top}px`;
  layer.style.width = `${active.origin.width}px`;
  layer.style.height = `${active.origin.height}px`;
  document.body.append(layer);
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
  finiteNonNegative(profile.inertia.distanceGainMs, "inertia distance gain");
  finiteNonNegative(profile.inertia.maximumDistance, "maximum inertia distance");
  finiteNonNegative(profile.inertia.maximumDurationMs, "maximum settle duration");
  finiteNonNegative(profile.correction.landingDistance, "landing distance");
  finiteNonNegative(profile.correction.landingDurationMs, "landing duration");
  finiteNonNegative(profile.correction.landingHoldMs, "landing hold");
  finiteNonNegative(profile.correction.durationMs, "correction duration");
}

function transformFor(active: ActiveDrag, x: number, y: number): string {
  return `translate3d(${x - active.startX}px, ${y - active.startY}px, 0)`;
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
  const inset = Math.max(0, resolveCssLength(target.surface, "--table-card-safe-inset"));
  return {
    x: clamp(
      point.x,
      bounds.left + inset + active.offsetX,
      bounds.right - inset - (active.origin.width - active.offsetX),
    ),
    y: clamp(
      point.y,
      bounds.top + inset + active.offsetY,
      bounds.bottom - inset - (active.origin.height - active.offsetY),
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
  }>;
  #active: ActiveDrag | null = null;
  #disposed = false;
  #finishing: ActiveDrag | null = null;
  #lastFeedbackAt = Number.NEGATIVE_INFINITY;
  #scrollFrame = 0;
  #suppressClick: Readonly<{ cardId: string; until: number }> | null = null;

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
    options.root.addEventListener("pointerdown", this.#onPointerDown);
    options.root.addEventListener("pointermove", this.#onPointerMove, { passive: false });
    options.root.addEventListener("pointerup", this.#onPointerUp);
    options.root.addEventListener("pointercancel", this.#onPointerCancel);
    options.root.addEventListener("lostpointercapture", this.#onLostPointerCapture);
    options.root.addEventListener("dragstart", this.#onNativeDragStart);
    options.root.addEventListener("selectstart", this.#onSelectStart);
    options.root.addEventListener("contextmenu", this.#onContextMenu);
    options.root.addEventListener("click", this.#onClick, { capture: true });
    options.document.addEventListener("visibilitychange", this.#onVisibilityChange);
    options.document.defaultView?.addEventListener("blur", this.#onWindowBlur);
    options.document.defaultView?.addEventListener("resize", this.#onGeometryChange);
    options.document.defaultView?.addEventListener("orientationchange", this.#onGeometryChange);
  }

  get active(): boolean {
    return this.#active !== null || this.#finishing !== null;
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
    for (const element of this.#options.document.elementsFromPoint(event.clientX, event.clientY)) {
      const card = element.closest<HTMLElement>("[data-card-id]");
      if (card?.dataset.cardId && this.#options.root.contains(card)) return card;
    }
    return null;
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
      this.active ||
      !event.isPrimary ||
      (event.button !== 0 && event.button !== -1)
    )
      return;
    const card = this.#cardAtPointer(event);
    const cardId = card?.dataset.cardId;
    if (!card || !cardId || !this.#options.root.contains(card)) return;
    if (this.#options.canStart && !this.#options.canStart(cardId)) return;
    const origin = card.getBoundingClientRect();
    const active: ActiveDrag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      cardId,
      card,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - origin.left,
      offsetY: event.clientY - origin.top,
      origin,
      currentX: event.clientX,
      currentY: event.clientY,
      renderedX: event.clientX,
      renderedY: event.clientY,
      dragging: false,
      samples: [],
    };
    this.#recordEvent(active, event);
    this.#active = active;
    try {
      card.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events and already-cancelled pointers may not be capturable.
    }
  };

  #startDrag(active: ActiveDrag): void {
    active.dragging = true;
    active.layer = createLayer(this.#options.document, active);
    active.card.dataset.dragging = "true";
    active.card.setAttribute("aria-grabbed", "true");
    this.#suppressClick = { cardId: active.cardId, until: performance.now() + 700 };
    this.#notify({ type: "drag_started", cardId: active.cardId }, true);
  }

  #setLayerPosition(active: ActiveDrag, x: number, y: number): void {
    if (!active.layer) return;
    active.renderedX = x;
    active.renderedY = y;
    active.layer.style.transform = transformFor(active, x, y);
  }

  #moveLayer(active: ActiveDrag, forceDirect = false): void {
    if (!active.layer) return;
    const profile = this.#profile();
    if (forceDirect || profile.followMode === "direct") {
      const view = this.#options.document.defaultView;
      if (active.followFrame && view) view.cancelAnimationFrame(active.followFrame);
      active.followFrame = undefined;
      this.#setLayerPosition(active, active.currentX, active.currentY);
      return;
    }
    if (active.followFrame) return;
    const view = this.#options.document.defaultView;
    if (!view) {
      this.#setLayerPosition(active, active.currentX, active.currentY);
      return;
    }
    const tick = (): void => {
      active.followFrame = undefined;
      if (this.#active !== active || !active.layer) return;
      const x = active.renderedX + (active.currentX - active.renderedX) * 0.45;
      const y = active.renderedY + (active.currentY - active.renderedY) * 0.45;
      this.#setLayerPosition(active, x, y);
      if (Math.hypot(active.currentX - x, active.currentY - y) > 0.5)
        active.followFrame = view.requestAnimationFrame(tick);
    };
    active.followFrame = view.requestAnimationFrame(tick);
  }

  #scheduleAutoScroll(): void {
    if (this.#scrollFrame !== 0) return;
    const view = this.#options.document.defaultView;
    if (!view) return;
    const tick = (): void => {
      this.#scrollFrame = 0;
      const active = this.#active;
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
    const active = this.#active;
    if (!active || event.pointerId !== active.pointerId) return;
    this.#recordEvent(active, event);
    if (!active.dragging) {
      const distance = Math.hypot(active.currentX - active.startX, active.currentY - active.startY);
      if (distance < activationDistance(this.#profile(), active.pointerType)) return;
      this.#startDrag(active);
    }
    event.preventDefault();
    this.#moveLayer(active);
    this.#scheduleAutoScroll();
    this.#updateTarget(active, targetAt(this.#options.document, active.currentX, active.currentY));
  };

  #releaseCapture(active: ActiveDrag): void {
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

  #cleanup(active: ActiveDrag): void {
    this.#stopAutoScroll();
    const view = this.#options.document.defaultView;
    if (active.followFrame && view) view.cancelAnimationFrame(active.followFrame);
    active.followFrame = undefined;
    active.layer?.remove();
    delete active.card.dataset.dragging;
    active.card.removeAttribute("aria-grabbed");
    this.#clearCardSelection(active);
    this.#releaseCapture(active);
  }

  async #animateLayer(
    active: ActiveDrag,
    end: Readonly<{ x: number; y: number }>,
    durationMs: number,
    signal: AbortSignal,
    easing = "cubic-bezier(0.16, 1, 0.3, 1)",
  ): Promise<void> {
    const layer = active.layer;
    if (!layer) return;
    const finalTransform = transformFor(active, end.x, end.y);
    const initialTransform =
      layer.style.transform || transformFor(active, active.currentX, active.currentY);
    if (durationMs <= 0 || typeof layer.animate !== "function") {
      layer.style.transform = finalTransform;
      return;
    }
    const animation = layer.animate(
      [{ transform: initialTransform }, { transform: finalTransform }],
      { duration: durationMs, easing, fill: "forwards" },
    );
    const cancel = (): void => animation.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await animation.finished;
      if (!signal.aborted) layer.style.transform = finalTransform;
    } catch {
      // Cancellation/disposal is a valid cleanup route.
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  }

  async #animateReturn(active: ActiveDrag, signal: AbortSignal): Promise<void> {
    const reduceMotion = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    await this.#animateLayer(
      active,
      { x: active.startX, y: active.startY },
      reduceMotion ? 0 : this.#profile().correction.durationMs,
      signal,
    );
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

  async #settleDrop(
    active: ActiveDrag,
    releaseTarget: DropTarget | null,
    signal: AbortSignal,
  ): Promise<DropTarget | null> {
    const profile = this.#profile();
    const reduced = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const velocity = estimateReleaseVelocity(active.samples, profile.inertia.sampleWindowMs);
    const releasePoint = { x: active.currentX, y: active.currentY };
    const projected =
      reduced || !profile.inertia.enabled
        ? { ...releasePoint, distance: 0, durationMs: 0 }
        : projectInertia(releasePoint, velocity, profile.inertia);
    const rawDistance = Math.hypot(projected.x - releasePoint.x, projected.y - releasePoint.y);
    if (rawDistance >= 0.5) {
      await this.#animateLayer(active, projected, projected.durationMs, signal);
      if (signal.aborted) return null;
      active.currentX = projected.x;
      active.currentY = projected.y;
      active.renderedX = projected.x;
      active.renderedY = projected.y;
    }
    const rawTarget = profile.inertia.affectsTarget
      ? targetAt(this.#options.document, projected.x, projected.y)
      : releaseTarget;
    const finalTarget = rawTarget ?? releaseTarget;
    const projectedCorrection = finalTarget
      ? clampPointerToTarget(active, finalTarget, projected)
      : undefined;
    const projectedCorrectionDistance = projectedCorrection
      ? Math.hypot(projectedCorrection.x - active.currentX, projectedCorrection.y - active.currentY)
      : 0;
    const needsCorrection = projectedCorrectionDistance >= 0.5 || !finalTarget;
    if (!reduced && needsCorrection && profile.correction.landingDistance >= 0.5) {
      const landingPoint = {
        x: active.currentX,
        y: active.currentY + profile.correction.landingDistance,
      };
      await this.#animateLayer(
        active,
        landingPoint,
        profile.correction.landingDurationMs,
        signal,
        "cubic-bezier(0.55, 0, 1, 0.45)",
      );
      if (signal.aborted) return null;
      active.currentX = landingPoint.x;
      active.currentY = landingPoint.y;
      active.renderedX = landingPoint.x;
      active.renderedY = landingPoint.y;
    }
    if (!reduced && needsCorrection)
      await this.#waitForLanding(profile.correction.landingHoldMs, signal);
    if (signal.aborted) return null;
    const corrected = finalTarget
      ? clampPointerToTarget(active, finalTarget, {
          x: active.currentX,
          y: active.currentY,
        })
      : undefined;
    const correctionDistance = corrected
      ? Math.hypot(corrected.x - active.currentX, corrected.y - active.currentY)
      : 0;
    if (corrected && correctionDistance >= 0.5) {
      await this.#animateLayer(
        active,
        corrected,
        reduced ? 0 : profile.correction.durationMs,
        signal,
      );
      if (signal.aborted) return null;
      active.currentX = corrected.x;
      active.currentY = corrected.y;
      active.renderedX = corrected.x;
      active.renderedY = corrected.y;
    }
    if (finalTarget)
      this.#updateTarget(active, finalTarget, active.notifiedTargetId !== finalTarget.containerId);
    return finalTarget;
  }

  async #finish(active: ActiveDrag, releaseTarget: DropTarget | null): Promise<void> {
    this.#finishing = active;
    active.abortController = new AbortController();
    const { signal } = active.abortController;
    const target = await this.#settleDrop(active, releaseTarget, signal);
    if (this.#finishing !== active || signal.aborted) return;
    let accepted = false;
    if (target) {
      try {
        accepted = await this.#options.onDrop(dropIntent(active, target), { signal });
      } catch {
        accepted = false;
      }
    }
    if (this.#finishing !== active || signal.aborted) return;
    if (accepted && target)
      this.#notify(
        { type: "drop_committed", cardId: active.cardId, containerId: target.containerId },
        true,
      );
    else {
      await this.#animateReturn(active, signal);
      if (this.#finishing !== active || signal.aborted) return;
      this.#notify(
        { type: "drop_rejected", cardId: active.cardId, reason: target ? "handler" : "miss" },
        true,
      );
    }
    if (this.#finishing !== active) return;
    this.#cleanup(active);
    this.#finishing = null;
  }

  readonly #onPointerUp = (event: PointerEvent): void => {
    const active = this.#active;
    if (!active || event.pointerId !== active.pointerId) return;
    this.#recordEvent(active, event);
    this.#active = null;
    if (!active.dragging) {
      this.#releaseCapture(active);
      return;
    }
    event.preventDefault();
    this.#stopAutoScroll();
    this.#moveLayer(active, true);
    const target = targetAt(this.#options.document, active.currentX, active.currentY);
    if (target && active.notifiedTargetId !== target.containerId)
      this.#updateTarget(active, target, true);
    void this.#finish(active, target);
  };

  readonly #onPointerCancel = (event: PointerEvent): void => {
    if (this.#active?.pointerId === event.pointerId) this.cancel();
  };

  readonly #onLostPointerCapture = (event: PointerEvent): void => {
    if (this.#finishing === null && this.#active?.pointerId === event.pointerId) this.cancel();
  };

  #eventTargetsCard(event: Event): boolean {
    const target = event.target;
    return target instanceof Element && Boolean(target.closest("[data-card-id]"));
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
    const suppressed = this.#suppressClick;
    if (!suppressed) return;
    if (performance.now() > suppressed.until) {
      this.#suppressClick = null;
      return;
    }
    const target = event.target;
    const cardId =
      target instanceof Element
        ? target.closest<HTMLElement>("[data-card-id]")?.dataset.cardId
        : undefined;
    if (cardId !== suppressed.cardId) return;
    this.#suppressClick = null;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  readonly #onVisibilityChange = (): void => {
    if (this.#options.document.visibilityState === "hidden") this.cancel();
  };

  readonly #onWindowBlur = (): void => this.cancel();
  readonly #onGeometryChange = (): void => this.cancel();

  cancel(): void {
    const active = this.#active;
    if (active) {
      this.#active = null;
      this.#cleanup(active);
      if (active.dragging) this.#notify({ type: "drag_cancelled", cardId: active.cardId }, true);
      return;
    }
    const finishing = this.#finishing;
    if (!finishing) return;
    this.#finishing = null;
    finishing.abortController?.abort();
    this.#cleanup(finishing);
    this.#notify({ type: "drag_cancelled", cardId: finishing.cardId }, true);
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.cancel();
    const { root, document } = this.#options;
    root.removeEventListener("pointerdown", this.#onPointerDown);
    root.removeEventListener("pointermove", this.#onPointerMove);
    root.removeEventListener("pointerup", this.#onPointerUp);
    root.removeEventListener("pointercancel", this.#onPointerCancel);
    root.removeEventListener("lostpointercapture", this.#onLostPointerCapture);
    root.removeEventListener("dragstart", this.#onNativeDragStart);
    root.removeEventListener("selectstart", this.#onSelectStart);
    root.removeEventListener("contextmenu", this.#onContextMenu);
    root.removeEventListener("click", this.#onClick, { capture: true });
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    document.defaultView?.removeEventListener("blur", this.#onWindowBlur);
    document.defaultView?.removeEventListener("resize", this.#onGeometryChange);
    document.defaultView?.removeEventListener("orientationchange", this.#onGeometryChange);
  }
}

export function createDragController(options: DragControllerOptions): DragController {
  return new PointerDragController(options);
}
