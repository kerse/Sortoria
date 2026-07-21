export type SpikeMetrics = Readonly<{
  frames: number;
  durationMs: number;
  inputToFirstFrameMs: number;
  inputToFrameP95Ms: number;
  p95FrameGapMs: number;
  maxFrameGapMs: number;
  longTasks: number | null;
  longTaskSupported: boolean;
  scrollDelta: number;
  topCardId: string | null;
  heapDeltaBytes: number | null;
  heapSamplesBytes: readonly number[] | null;
  frameGapsMs: readonly number[];
  inputLatenciesMs: readonly number[];
}>;

type MemoryPerformance = Performance &
  Readonly<{ memory?: Readonly<{ usedJSHeapSize: number }> | undefined }>;

type PointerHarness = Readonly<{
  pointerDown(clientX: number, clientY: number): void;
  pointerMove(clientX: number, clientY: number): Promise<void>;
  pointerUp(clientX: number, clientY: number): void;
  dispose(): void;
}>;

function percentile(values: readonly number[], ratio: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))] ?? 0;
}

function createPointerHarness(
  surface: HTMLElement,
  card: HTMLElement,
  onVisualFrame: (frameAt: number, inputAt: number) => void,
  onPointerStart?: () => void,
  onPointerEnd?: () => void,
): PointerHarness {
  let activePointer: number | null = null;
  let startX = 0;
  let startY = 0;
  let pendingFrame = 0;
  let pendingPointerEnd = false;
  let resolveSyntheticMove: (() => void) | undefined;

  const onPointerDown = (event: PointerEvent): void => {
    if (activePointer !== null || !event.isPrimary) return;
    activePointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    onPointerStart?.();
    try {
      card.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic traces do not create a browser-managed active pointer.
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== activePointer || pendingFrame !== 0) return;
    const inputAt = performance.now();
    const translateX = event.clientX - startX;
    const translateY = event.clientY - startY;
    const pointerY = event.clientY;
    pendingFrame = requestAnimationFrame(() => {
      const frameAt = performance.now();
      pendingFrame = 0;
      card.style.translate = `${Math.round(translateX)}px ${Math.round(translateY)}px`;
      const surfaceRect = surface.getBoundingClientRect();
      const edgeSize = Math.min(64, surfaceRect.height / 4);
      if (pointerY >= surfaceRect.bottom - edgeSize) surface.scrollTop += 3;
      else if (pointerY <= surfaceRect.top + edgeSize) surface.scrollTop -= 3;
      onVisualFrame(frameAt, inputAt);
      resolveSyntheticMove?.();
      resolveSyntheticMove = undefined;
      if (pendingPointerEnd) {
        pendingPointerEnd = false;
        onPointerEnd?.();
      }
    });
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    if (pendingFrame === 0) onPointerEnd?.();
    else pendingPointerEnd = true;
  };

  card.addEventListener("pointerdown", onPointerDown);
  card.addEventListener("pointermove", onPointerMove);
  card.addEventListener("pointerup", onPointerUp);
  card.addEventListener("pointercancel", onPointerUp);

  const dispatch = (type: string, clientX: number, clientY: number): void => {
    card.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        clientX,
        clientY,
        isPrimary: true,
        pointerId: 1,
        pointerType: "touch",
      }),
    );
  };

  return {
    pointerDown(clientX, clientY) {
      dispatch("pointerdown", clientX, clientY);
    },
    pointerMove(clientX, clientY) {
      return new Promise<void>((resolve) => {
        resolveSyntheticMove = resolve;
        dispatch("pointermove", clientX, clientY);
      });
    },
    pointerUp(clientX, clientY) {
      dispatch("pointerup", clientX, clientY);
    },
    dispose() {
      if (pendingFrame !== 0) cancelAnimationFrame(pendingFrame);
      card.removeEventListener("pointerdown", onPointerDown);
      card.removeEventListener("pointermove", onPointerMove);
      card.removeEventListener("pointerup", onPointerUp);
      card.removeEventListener("pointercancel", onPointerUp);
    },
  };
}

export async function runManualSpikeMeasurement(
  surface: HTMLElement,
  card: HTMLElement,
): Promise<SpikeMetrics> {
  const frameGaps: number[] = [];
  const inputLatencies: number[] = [];
  const heapSamples: number[] = [];
  const memory = (performance as MemoryPerformance).memory;
  const initialScroll = surface.scrollTop;
  const initialHeap = memory?.usedJSHeapSize;
  if (initialHeap !== undefined) heapSamples.push(initialHeap);
  const longTaskSupported =
    typeof PerformanceObserver !== "undefined" &&
    (PerformanceObserver.supportedEntryTypes?.includes("longtask") ?? false);
  let longTasks = 0;
  const observer = longTaskSupported
    ? new PerformanceObserver((list) => {
        longTasks += list.getEntries().length;
      })
    : undefined;
  observer?.observe({ entryTypes: ["longtask"] });
  let startedAt = 0;
  let previousFrame: number | undefined;
  let resolveEnd: (() => void) | undefined;
  const ended = new Promise<void>((resolve) => {
    resolveEnd = resolve;
  });
  const harness = createPointerHarness(
    surface,
    card,
    (frameAt, inputAt) => {
      inputLatencies.push(frameAt - inputAt);
      if (previousFrame !== undefined) frameGaps.push(frameAt - previousFrame);
      previousFrame = frameAt;
      if (inputLatencies.length % 30 === 0 && memory) heapSamples.push(memory.usedJSHeapSize);
    },
    () => {
      startedAt = performance.now();
    },
    () => resolveEnd?.(),
  );
  await ended;
  const durationMs = performance.now() - startedAt;
  const movedRect = card.getBoundingClientRect();
  const top = document.elementFromPoint(
    movedRect.left + movedRect.width / 2,
    movedRect.top + movedRect.height / 2,
  );
  harness.dispose();
  longTasks += observer?.takeRecords().length ?? 0;
  observer?.disconnect();
  const finalHeap = memory?.usedJSHeapSize;
  if (finalHeap !== undefined) heapSamples.push(finalHeap);
  card.style.translate = "";
  return {
    frames: inputLatencies.length,
    durationMs,
    inputToFirstFrameMs: inputLatencies[0] ?? 0,
    inputToFrameP95Ms: percentile(inputLatencies, 0.95),
    p95FrameGapMs: percentile(frameGaps, 0.95),
    maxFrameGapMs: frameGaps.length === 0 ? 0 : Math.max(...frameGaps),
    longTasks: longTaskSupported ? longTasks : null,
    longTaskSupported,
    scrollDelta: surface.scrollTop - initialScroll,
    topCardId:
      top instanceof HTMLElement
        ? (top.closest<HTMLElement>("[data-card-id]")?.dataset.cardId ?? null)
        : null,
    heapDeltaBytes:
      initialHeap === undefined || finalHeap === undefined ? null : finalHeap - initialHeap,
    heapSamplesBytes: heapSamples.length === 0 ? null : heapSamples,
    frameGapsMs: frameGaps,
    inputLatenciesMs: inputLatencies,
  };
}

export async function runSpikeMeasurement(
  surface: HTMLElement,
  card: HTMLElement,
): Promise<SpikeMetrics> {
  const frameGaps: number[] = [];
  const inputLatencies: number[] = [];
  const heapSamples: number[] = [];
  const longTaskSupported =
    typeof PerformanceObserver !== "undefined" &&
    (PerformanceObserver.supportedEntryTypes?.includes("longtask") ?? false);
  let longTasks = 0;
  const observer = longTaskSupported
    ? new PerformanceObserver((list) => {
        longTasks += list.getEntries().length;
      })
    : undefined;
  observer?.observe({ entryTypes: ["longtask"] });

  const frames = 180;
  const initialScroll = surface.scrollTop;
  const initialHeap = (performance as MemoryPerformance).memory?.usedJSHeapSize;
  if (initialHeap !== undefined) heapSamples.push(initialHeap);
  const startedAt = performance.now();
  let previousFrame: number | undefined;
  const harness = createPointerHarness(surface, card, (frameAt, inputAt) => {
    inputLatencies.push(frameAt - inputAt);
    if (previousFrame !== undefined) frameGaps.push(frameAt - previousFrame);
    previousFrame = frameAt;
  });
  const cardRect = card.getBoundingClientRect();
  const surfaceRect = surface.getBoundingClientRect();
  const startX = cardRect.left + cardRect.width / 2;
  const startY = cardRect.top + cardRect.height / 2;
  const endY = Math.max(startY + 190, surfaceRect.bottom - 4);
  harness.pointerDown(startX, startY);

  for (let frame = 0; frame < frames; frame += 1) {
    const progress = frame / (frames - 1);
    await harness.pointerMove(startX + progress * 72, startY + progress * (endY - startY));
    if ((frame + 1) % 30 === 0) {
      const heap = (performance as MemoryPerformance).memory?.usedJSHeapSize;
      if (heap !== undefined) heapSamples.push(heap);
    }
  }

  const durationMs = performance.now() - startedAt;
  const movedRect = card.getBoundingClientRect();
  const top = document.elementFromPoint(
    movedRect.left + movedRect.width / 2,
    movedRect.top + movedRect.height / 2,
  );
  harness.pointerUp(startX + 72, endY);
  harness.dispose();
  longTasks += observer?.takeRecords().length ?? 0;
  observer?.disconnect();
  const finalHeap = (performance as MemoryPerformance).memory?.usedJSHeapSize;
  if (finalHeap !== undefined) heapSamples.push(finalHeap);
  card.style.translate = "";

  return {
    frames,
    durationMs,
    inputToFirstFrameMs: inputLatencies[0] ?? 0,
    inputToFrameP95Ms: percentile(inputLatencies, 0.95),
    p95FrameGapMs: percentile(frameGaps, 0.95),
    maxFrameGapMs: frameGaps.length === 0 ? 0 : Math.max(...frameGaps),
    longTasks: longTaskSupported ? longTasks : null,
    longTaskSupported,
    scrollDelta: surface.scrollTop - initialScroll,
    topCardId:
      top instanceof HTMLElement
        ? (top.closest<HTMLElement>("[data-card-id]")?.dataset.cardId ?? null)
        : null,
    heapDeltaBytes:
      initialHeap === undefined || finalHeap === undefined ? null : finalHeap - initialHeap,
    heapSamplesBytes: heapSamples.length === 0 ? null : heapSamples,
    frameGapsMs: frameGaps,
    inputLatenciesMs: inputLatencies,
  };
}
