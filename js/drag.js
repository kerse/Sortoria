const DRAG_THRESHOLD = 7;
const DROP_TOLERANCE = 14;
const EDGE_SIZE = 72;
const MAX_SCROLL_SPEED = 12;

let drag = null;
let frameId = 0;
let suppressClickUntil = 0;

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function cloneTransform(left, top) {
  return prefersReducedMotion()
    ? `translate3d(${left}px, ${top}px, 0)`
    : `translate3d(${left}px, ${top}px, 0) scale(1.03) rotate(-1.5deg)`;
}

function distanceFromRect(x, y, rect) {
  const dx = Math.max(rect.left - x, 0, x - rect.right);
  const dy = Math.max(rect.top - y, 0, y - rect.bottom);
  return Math.hypot(dx, dy);
}

function findDropTarget(x, y) {
  const direct = document.elementsFromPoint(x, y)
    .map((element) => element.closest?.("[data-container-id]"))
    .find(Boolean);
  if (direct) return direct;

  const nearby = [...document.querySelectorAll("[data-container-id]")]
    .map((element) => ({ element, distance: distanceFromRect(x, y, element.getBoundingClientRect()) }))
    .filter((candidate) => candidate.distance <= DROP_TOLERANCE)
    .sort((left, right) => left.distance - right.distance);
  if (!nearby.length) return null;
  if (nearby[1] && Math.abs(nearby[0].distance - nearby[1].distance) < 2) return null;
  return nearby[0].element;
}

function insertionIndex(container, x, y, cardId) {
  const cards = [...container.querySelectorAll(".game-card")].filter((element) => element.dataset.cardId !== cardId);
  const index = cards.findIndex((element) => {
    const rect = element.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;
    const centerX = rect.left + rect.width / 2;
    return y < centerY - 4 || (Math.abs(y - centerY) <= 4 && x < centerX);
  });
  return index === -1 ? cards.length : index;
}

function freeDropPosition(target, current) {
  const surface = target.querySelector(".game-zone__cards, .card-tray__cards");
  if (!surface) return null;
  const rect = surface.getBoundingClientRect();
  const insetX = Math.min(4, Math.max(0, (rect.width - current.width) / 2));
  const insetY = Math.min(4, Math.max(0, (rect.height - current.height) / 2));
  const maxX = Math.max(insetX, rect.width - current.width - insetX);
  const maxY = Math.max(insetY, rect.height - current.height - insetY);
  const prior = current.state.placements[current.cardId].position;
  return {
    x: Math.max(insetX, Math.min(current.clientX - rect.left - current.offsetX, maxX)),
    y: Math.max(insetY, Math.min(current.clientY - rect.top - current.offsetY, maxY)),
    rotation: prior.rotation,
  };
}

function setDropTarget(target) {
  const previous = drag?.overElement;
  if (previous === target) return;
  previous?.classList.remove("is-drop-target");
  target?.classList.add("is-drop-target");
  if (drag) {
    drag.overElement = target;
    drag.state.activeDrag.overContainerId = target?.dataset.containerId ?? null;
  }
  if (target && navigator.vibrate) {
    try { navigator.vibrate(8); } catch { /* optional enhancement */ }
  }
}

export function getAutoScrollSpeed(y, viewportHeight = window.innerHeight) {
  if (y < EDGE_SIZE) return -MAX_SCROLL_SPEED * Math.min(1, Math.max(0, 1 - y / EDGE_SIZE));
  if (y > viewportHeight - EDGE_SIZE) {
    return MAX_SCROLL_SPEED * Math.min(1, Math.max(0, 1 - (viewportHeight - y) / EDGE_SIZE));
  }
  return 0;
}

function paintFrame() {
  frameId = 0;
  if (!drag?.started) return;
  const { clientX, clientY, offsetX, offsetY } = drag;
  const left = clientX - offsetX;
  const top = clientY - offsetY;
  drag.clone.style.transform = cloneTransform(left, top);

  const speed = getAutoScrollSpeed(clientY);
  const scrollBefore = window.scrollY;
  if (Math.abs(speed) > 0.5) window.scrollBy(0, speed);
  const didScroll = window.scrollY !== scrollBefore;
  setDropTarget(findDropTarget(clientX, clientY));
  if (Math.abs(speed) > 0.5 && didScroll) scheduleFrame();
}

function scheduleFrame() {
  if (!frameId) frameId = requestAnimationFrame(paintFrame);
}

function beginVisualDrag() {
  if (!drag || drag.started) return;
  drag.started = true;
  drag.source.classList.remove("game-card--pressed");
  drag.state.activeDrag.started = true;
  drag.state.cardStatus[drag.cardId] = "dragging";
  drag.source.classList.add("is-drag-placeholder", "game-card--dragging");
  Object.assign(drag.source.style, {
    width: `${drag.width}px`,
    height: `${drag.height}px`,
    flex: `0 0 ${drag.width}px`,
  });

  const clone = drag.source.cloneNode(true);
  clone.classList.remove("is-drag-placeholder");
  clone.classList.add("drag-clone");
  if (prefersReducedMotion()) clone.classList.add("drag-clone--reduced");
  clone.removeAttribute("data-action");
  clone.removeAttribute("data-card-id");
  clone.removeAttribute("aria-label");
  clone.removeAttribute("id");
  clone.setAttribute("aria-hidden", "true");
  Object.assign(clone.style, { width: `${drag.width}px`, height: `${drag.height}px` });
  document.body.append(clone);
  drag.clone = clone;
  scheduleFrame();
}

function clearDragDom({ keepClone = false } = {}) {
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
  drag?.overElement?.classList.remove("is-drop-target");
  if (drag?.source?.isConnected) {
    drag.source.classList.remove("is-drag-placeholder");
    drag.source.classList.remove("game-card--dragging");
    drag.source.classList.remove("game-card--pressed");
    drag.source.style.removeProperty("width");
    drag.source.style.removeProperty("height");
    drag.source.style.removeProperty("flex");
    if (drag.state?.placements?.[drag.cardId]) drag.source.style.zIndex = drag.state.placements[drag.cardId].z;
  }
  if (!keepClone) drag?.clone?.remove();
}

function animateCloneTo(rect, onFinish) {
  if (!drag?.clone || !rect) {
    onFinish();
    return;
  }
  const fromX = drag.clientX - drag.offsetX;
  const fromY = drag.clientY - drag.offsetY;
  if (prefersReducedMotion()) {
    drag.clone.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
    onFinish();
    return;
  }
  const animation = drag.clone.animate([
    { transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(1.03) rotate(-1.5deg)`, opacity: 1 },
    { transform: `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1) rotate(0deg)`, opacity: 0.85 },
  ], { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
  animation.finished.catch(() => {}).finally(onFinish);
}

export function cancelActiveDrag() {
  if (!drag) return;
  const current = drag;
  clearDragDom();
  if (current.state.cardStatus[current.cardId] === "dragging") current.state.cardStatus[current.cardId] = "idle";
  current.state.activeDrag = null;
  try {
    if (current.source.hasPointerCapture?.(current.pointerId)) current.source.releasePointerCapture(current.pointerId);
  } catch { /* capture may already be gone */ }
  drag = null;
}

export function initializeDragAndDrop({ root, getState, getLevel, onDrop }) {
  function onPointerDown(event) {
    const source = event.target.closest(".game-card");
    const state = getState();
    const level = getLevel();
    if (!source || !root.contains(source) || !state || !level || state.phase === "completed" || drag) return;
    if (event.button !== undefined && event.button !== 0) return;

    const rect = source.getBoundingClientRect();
    const placement = state.placements[source.dataset.cardId];
    source.style.zIndex = state.nextZ;
    source.setPointerCapture(event.pointerId);
    source.classList.add("game-card--pressed");
    state.activeDrag = {
      pointerId: event.pointerId,
      cardId: source.dataset.cardId,
      sourceContainerId: placement.containerId,
      sourceIndex: placement.index,
      width: rect.width,
      height: rect.height,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      overContainerId: null,
      started: false,
    };
    drag = {
      state,
      level,
      source,
      cardId: source.dataset.cardId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      clientX: event.clientX,
      clientY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      originRect: rect,
      started: false,
      clone: null,
      overElement: null,
    };
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    if (!drag.started && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= DRAG_THRESHOLD) beginVisualDrag();
    if (drag.started) {
      event.preventDefault();
      scheduleFrame();
    }
  }

  function finishPointer(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.started) {
      drag.source.classList.remove("game-card--pressed");
      drag.state.activeDrag = null;
      drag = null;
      return;
    }

    const current = drag;
    current.clientX = event.clientX;
    current.clientY = event.clientY;
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    const finalLeft = current.clientX - current.offsetX;
    const finalTop = current.clientY - current.offsetY;
    current.clone.style.transform = cloneTransform(finalLeft, finalTop);
    setDropTarget(findDropTarget(current.clientX, current.clientY));
    suppressClickUntil = performance.now() + 500;
    const target = current.overElement;
    const targetId = target?.dataset.containerId ?? null;
    const targetIndex = target ? insertionIndex(target, current.clientX, current.clientY, current.cardId) : current.state.activeDrag.sourceIndex;
    const targetPosition = target ? freeDropPosition(target, current) : null;
    current.state.cardStatus[current.cardId] = "idle";
    current.state.activeDrag = null;
    const returnRect = current.source.getBoundingClientRect();
    clearDragDom({ keepClone: true });

    if (targetId) onDrop(current.cardId, targetId, targetIndex, targetPosition);
    const destination = targetId
      ? root.querySelector(`[data-card-id="${CSS.escape(current.cardId)}"]`)?.getBoundingClientRect()
      : returnRect;
    animateCloneTo(destination, () => {
      current.clone?.remove();
      if (!targetId && current.source.isConnected) {
        current.source.classList.remove("is-drag-placeholder");
        current.source.style.removeProperty("width");
        current.source.style.removeProperty("height");
        current.source.style.removeProperty("flex");
      }
    });
    drag = null;
  }

  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", finishPointer);
  root.addEventListener("pointercancel", (event) => {
    if (drag && event.pointerId === drag.pointerId) cancelActiveDrag();
  });
  root.addEventListener("lostpointercapture", (event) => {
    if (drag && event.pointerId === drag.pointerId) cancelActiveDrag();
  });
  root.addEventListener("click", (event) => {
    if (performance.now() < suppressClickUntil && event.target.closest(".game-card")) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  root.addEventListener("dragstart", (event) => {
    if (event.target.closest(".game-card")) event.preventDefault();
  });
  root.addEventListener("contextmenu", (event) => {
    if (event.target.closest(".game-card")) event.preventDefault();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelActiveDrag();
  });
  window.addEventListener("orientationchange", cancelActiveDrag);
  screen.orientation?.addEventListener?.("change", cancelActiveDrag);
}
