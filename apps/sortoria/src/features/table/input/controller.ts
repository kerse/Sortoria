import { resolveCssLength, unprojectPlacement } from "../rendering/geometry.js";
import type { DragController, DragControllerOptions, DragFeedback, DropIntent } from "./types.js";

type DropTarget = Readonly<{
  containerId: string;
  surface: HTMLElement;
}>;

type ActiveDrag = {
  pointerId: number;
  cardId: string;
  card: HTMLElement;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  origin: DOMRect;
  currentX: number;
  currentY: number;
  dragging: boolean;
  layer?: HTMLElement | undefined;
  targetId?: string | null | undefined;
  notifiedTargetId?: string | undefined;
  abortController?: AbortController | undefined;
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

class PointerDragController implements DragController {
  readonly #options: Readonly<{
    document: Document;
    root: HTMLElement;
    onDrop: DragControllerOptions["onDrop"];
    threshold: number;
    feedbackThrottleMs: number;
    autoScrollEdge: number;
    autoScrollStep: number;
    feedback?: DragControllerOptions["feedback"];
    canStart?: DragControllerOptions["canStart"];
  }>;
  #active: ActiveDrag | null = null;
  #disposed = false;
  #finishing: ActiveDrag | null = null;
  #lastFeedbackAt = Number.NEGATIVE_INFINITY;
  #lastStackKey = "";
  #lastStackIndex = 0;
  #lastStackAt = Number.NEGATIVE_INFINITY;
  #lastStackX = 0;
  #lastStackY = 0;
  #scrollFrame = 0;

  constructor(options: DragControllerOptions) {
    this.#options = {
      ...options,
      threshold: options.threshold ?? 8,
      feedbackThrottleMs: options.feedbackThrottleMs ?? 50,
      autoScrollEdge: options.autoScrollEdge ?? 48,
      autoScrollStep: options.autoScrollStep ?? 8,
    };
    if (!Number.isFinite(this.#options.threshold) || this.#options.threshold < 0)
      throw new RangeError("drag threshold must be non-negative");
    if (!Number.isFinite(this.#options.feedbackThrottleMs) || this.#options.feedbackThrottleMs < 0)
      throw new RangeError("feedback throttle must be non-negative");
    if (!Number.isFinite(this.#options.autoScrollEdge) || this.#options.autoScrollEdge < 0)
      throw new RangeError("auto-scroll edge must be non-negative");
    if (!Number.isFinite(this.#options.autoScrollStep) || this.#options.autoScrollStep < 0)
      throw new RangeError("auto-scroll step must be non-negative");
    options.root.addEventListener("pointerdown", this.#onPointerDown);
    options.root.addEventListener("pointermove", this.#onPointerMove, { passive: false });
    options.root.addEventListener("pointerup", this.#onPointerUp);
    options.root.addEventListener("pointercancel", this.#onPointerCancel);
    options.root.addEventListener("lostpointercapture", this.#onLostPointerCapture);
    options.document.addEventListener("visibilitychange", this.#onVisibilityChange);
    options.document.defaultView?.addEventListener("blur", this.#onWindowBlur);
    options.document.defaultView?.addEventListener("resize", this.#onGeometryChange);
    options.document.defaultView?.addEventListener("orientationchange", this.#onGeometryChange);
  }

  get active(): boolean {
    return this.#active !== null || this.#finishing !== null;
  }

  #notify(feedback: DragFeedback, force = false): boolean {
    const now = performance.now();
    const throttledTarget =
      feedback.type === "drop_target_changed" && feedback.containerId !== null;
    if (!force && throttledTarget && now - this.#lastFeedbackAt < this.#options.feedbackThrottleMs)
      return false;
    // Only repeated target-hover feedback is throttled. A forced lift/commit cue must not
    // suppress the first target entered immediately afterward, and crossing empty space
    // must not consume the target-enter cooldown.
    if (!force && throttledTarget) this.#lastFeedbackAt = now;
    try {
      this.#options.feedback?.notify(feedback);
    } catch {
      // Optional feedback must never break pointer cleanup or a valid drop.
    }
    return true;
  }

  #cardAtPointer(event: PointerEvent): HTMLElement | null {
    const cards: HTMLElement[] = [];
    const seen = new Set<string>();
    for (const element of this.#options.document.elementsFromPoint(event.clientX, event.clientY)) {
      const card = element.closest<HTMLElement>("[data-card-id]");
      const cardId = card?.dataset.cardId;
      if (!card || !cardId || seen.has(cardId) || !this.#options.root.contains(card)) continue;
      seen.add(cardId);
      cards.push(card);
    }
    if (cards.length === 0) {
      this.#lastStackKey = "";
      return null;
    }
    const key = cards.map((card) => card.dataset.cardId).join("\u0000");
    const now = this.#options.document.defaultView?.performance.now() ?? performance.now();
    const repeated =
      key === this.#lastStackKey &&
      now - this.#lastStackAt <= 1500 &&
      Math.hypot(event.clientX - this.#lastStackX, event.clientY - this.#lastStackY) <= 24;
    this.#lastStackIndex = repeated ? (this.#lastStackIndex + 1) % cards.length : 0;
    this.#lastStackKey = key;
    this.#lastStackAt = now;
    this.#lastStackX = event.clientX;
    this.#lastStackY = event.clientY;
    return cards[this.#lastStackIndex] ?? null;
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
    this.#active = {
      pointerId: event.pointerId,
      cardId,
      card,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - origin.left,
      offsetY: event.clientY - origin.top,
      origin,
      currentX: event.clientX,
      currentY: event.clientY,
      dragging: false,
    };
  };

  #startDrag(active: ActiveDrag): void {
    this.#lastStackKey = "";
    active.dragging = true;
    active.layer = createLayer(this.#options.document, active);
    active.card.dataset.dragging = "true";
    active.card.setAttribute("aria-grabbed", "true");
    try {
      active.card.setPointerCapture(active.pointerId);
    } catch {
      // Synthetic tests and already-cancelled pointers may not be capturable.
    }
    this.#notify({ type: "drag_started", cardId: active.cardId }, true);
  }

  #moveLayer(active: ActiveDrag): void {
    if (!active.layer) return;
    active.layer.style.transform = `translate3d(${active.currentX - active.startX}px, ${
      active.currentY - active.startY
    }px, 0)`;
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

  readonly #onPointerMove = (event: PointerEvent): void => {
    const active = this.#active;
    if (!active || event.pointerId !== active.pointerId) return;
    active.currentX = event.clientX;
    active.currentY = event.clientY;
    if (!active.dragging) {
      const distance = Math.hypot(event.clientX - active.startX, event.clientY - active.startY);
      if (distance < this.#options.threshold) return;
      this.#startDrag(active);
    }
    event.preventDefault();
    this.#moveLayer(active);
    this.#scheduleAutoScroll();
    const targetId =
      targetAt(this.#options.document, event.clientX, event.clientY)?.containerId ?? null;
    if (targetId !== active.targetId) {
      active.targetId = targetId;
      const notified = this.#notify({
        type: "drop_target_changed",
        cardId: active.cardId,
        containerId: targetId,
      });
      if (notified && targetId) active.notifiedTargetId = targetId;
    }
  };

  #releaseCapture(active: ActiveDrag): void {
    try {
      if (active.card.hasPointerCapture(active.pointerId))
        active.card.releasePointerCapture(active.pointerId);
    } catch {
      // Capture may already have been released by the browser.
    }
  }

  #cleanup(active: ActiveDrag): void {
    this.#stopAutoScroll();
    active.layer?.remove();
    delete active.card.dataset.dragging;
    active.card.removeAttribute("aria-grabbed");
    this.#releaseCapture(active);
  }

  async #animateReturn(active: ActiveDrag): Promise<void> {
    const layer = active.layer;
    if (!layer || typeof layer.animate !== "function") return;
    const currentTransform = layer.style.transform || "translate3d(0, 0, 0)";
    const reduceMotion = this.#options.document.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const animation = layer.animate(
      [{ transform: currentTransform }, { transform: "translate3d(0, 0, 0)" }],
      { duration: reduceMotion ? 0 : 120, easing: "ease-out" },
    );
    try {
      await animation.finished;
    } catch {
      // Cancellation/disposal is a valid cleanup route.
    }
  }

  async #finish(active: ActiveDrag, target: DropTarget | null): Promise<void> {
    this.#finishing = active;
    active.abortController = new AbortController();
    let accepted = false;
    if (target) {
      try {
        accepted = await this.#options.onDrop(dropIntent(active, target), {
          signal: active.abortController.signal,
        });
      } catch {
        accepted = false;
      }
    }
    if (this.#finishing !== active) return;
    if (accepted && target)
      this.#notify(
        { type: "drop_committed", cardId: active.cardId, containerId: target.containerId },
        true,
      );
    else {
      await this.#animateReturn(active);
      if (this.#finishing !== active) return;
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
    this.#active = null;
    if (!active.dragging) {
      this.#releaseCapture(active);
      return;
    }
    active.currentX = event.clientX;
    active.currentY = event.clientY;
    this.#stopAutoScroll();
    this.#moveLayer(active);
    const target = targetAt(this.#options.document, event.clientX, event.clientY);
    if (target && active.targetId !== target.containerId) {
      active.targetId = target.containerId;
    }
    if (target && active.notifiedTargetId !== target.containerId) {
      this.#notify(
        {
          type: "drop_target_changed",
          cardId: active.cardId,
          containerId: target.containerId,
        },
        true,
      );
      active.notifiedTargetId = target.containerId;
    }
    void this.#finish(active, target);
  };

  readonly #onPointerCancel = (event: PointerEvent): void => {
    if (this.#active?.pointerId === event.pointerId) this.cancel();
  };

  readonly #onLostPointerCapture = (event: PointerEvent): void => {
    if (this.#finishing === null && this.#active?.pointerId === event.pointerId) this.cancel();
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
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    document.defaultView?.removeEventListener("blur", this.#onWindowBlur);
    document.defaultView?.removeEventListener("resize", this.#onGeometryChange);
    document.defaultView?.removeEventListener("orientationchange", this.#onGeometryChange);
  }
}

export function createDragController(options: DragControllerOptions): DragController {
  return new PointerDragController(options);
}
