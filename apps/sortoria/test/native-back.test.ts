import { describe, expect, it, vi } from "vitest";
import { bindNativeRootBack } from "../src/app/native-back.js";
import type { BackPort } from "../src/platform/ports/index.js";

function backPort(): BackPort & { press(): void; subscribers(): number } {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    press() {
      for (const listener of listeners) listener();
    },
    subscribers: () => listeners.size,
  };
}

describe("native root Back", () => {
  it("lets transient UI consume Back before exiting the Activity", () => {
    const back = backPort();
    const exit = vi.fn();
    const onBack = vi.fn();
    const view = { back: vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false) };
    const dispose = bindNativeRootBack(back, view, exit, onBack);
    back.press();
    expect(exit).not.toHaveBeenCalled();
    back.press();
    expect(exit).toHaveBeenCalledOnce();
    expect(onBack).toHaveBeenCalledTimes(2);
    dispose();
    expect(back.subscribers()).toBe(0);
  });
});
