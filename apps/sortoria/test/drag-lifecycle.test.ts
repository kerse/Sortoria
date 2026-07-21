import { describe, expect, it, vi } from "vitest";
import { bindDragToLifecycle } from "../src/features/table/input/index.js";
import type { LifecyclePort, LifecycleState } from "../src/platform/ports/index.js";

function lifecycle(initial: LifecycleState): LifecyclePort & { set(state: LifecycleState): void } {
  let state = initial;
  const listeners = new Set<(next: LifecycleState) => void>();
  return {
    current: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next) {
      state = next;
      for (const listener of listeners) listener(next);
    },
  };
}

describe("drag lifecycle binding", () => {
  it("cancels transient input on native-style background and unsubscribes", () => {
    const source = lifecycle("active");
    const cancel = vi.fn();
    const unbind = bindDragToLifecycle({ cancel }, source);
    source.set("background");
    expect(cancel).toHaveBeenCalledOnce();
    source.set("active");
    unbind();
    source.set("background");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("cancels immediately when composition starts in background", () => {
    const cancel = vi.fn();
    const unbind = bindDragToLifecycle({ cancel }, lifecycle("background"));
    expect(cancel).toHaveBeenCalledOnce();
    unbind();
  });
});
