import type { AppPlugin } from "@capacitor/app";
import type { HapticsPlugin } from "@capacitor/haptics";
import type { StatusBarPlugin } from "@capacitor/status-bar";
import { describe, expect, it, vi } from "vitest";
import {
  createCapacitorBackPort,
  createCapacitorHapticsPort,
  createCapacitorLifecyclePort,
  initializeCapacitorSystemBars,
} from "../src/platform/capacitor/index.js";

describe("Capacitor platform adapters", () => {
  it("maps native app state and removes lifecycle listeners", async () => {
    let stateListener: ((state: { isActive: boolean }) => void) | undefined;
    const remove = vi.fn(async () => undefined);
    const app = {
      getState: vi.fn(async () => ({ isActive: true })),
      addListener: vi.fn(
        async (_event: string, listener: (state: { isActive: boolean }) => void) => {
          stateListener = listener;
          return { remove };
        },
      ),
    } as unknown as Pick<AppPlugin, "addListener" | "getState">;
    const lifecycle = createCapacitorLifecyclePort({ visibilityState: "visible" } as Document, app);
    const observed: string[] = [];
    const unsubscribe = lifecycle.subscribe((state) => observed.push(state));
    stateListener?.({ isActive: false });
    expect(lifecycle.current()).toBe("background");
    expect(observed).toEqual(["background"]);
    unsubscribe();
    await Promise.resolve();
    expect(remove).toHaveBeenCalledOnce();
  });

  it("contains native haptic failures and maps success/warning/selection", async () => {
    const haptics = {
      impact: vi.fn(async () => undefined),
      notification: vi.fn(async () => undefined),
      selectionChanged: vi.fn(async () => undefined),
    } as unknown as Pick<HapticsPlugin, "impact" | "notification" | "selectionChanged">;
    const port = createCapacitorHapticsPort(haptics);
    await port.pulse("drop_target_selection");
    await port.pulse("check_incorrect");
    await port.pulse("level_success");
    await port.pulse("card_drop_medium");
    expect(haptics.selectionChanged).toHaveBeenCalledOnce();
    expect(haptics.notification).toHaveBeenCalledTimes(2);
    expect(haptics.impact).toHaveBeenCalledOnce();
    haptics.impact = vi.fn(async () => {
      throw new Error("unsupported");
    });
    await expect(port.pulse("card_lift_light")).resolves.toMatchObject({
      ok: false,
      operation: "haptics",
    });
  });

  it("binds native Back with deterministic cleanup", async () => {
    let backListener: (() => void) | undefined;
    const remove = vi.fn(async () => undefined);
    const app = {
      addListener: vi.fn(async (_event: string, listener: () => void) => {
        backListener = listener;
        return { remove };
      }),
    } as unknown as Pick<AppPlugin, "addListener">;
    const listener = vi.fn();
    const unsubscribe = createCapacitorBackPort(app).subscribe(listener);
    await Promise.resolve();
    backListener?.();
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
    await Promise.resolve();
    backListener?.();
    expect(listener).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });

  it("configures edge-to-edge system bars and contains plugin errors", async () => {
    const statusBar = {
      setOverlaysWebView: vi.fn(async () => undefined),
      setStyle: vi.fn(async () => undefined),
    } as unknown as Pick<StatusBarPlugin, "setOverlaysWebView" | "setStyle">;
    await expect(initializeCapacitorSystemBars(statusBar)).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    statusBar.setStyle = vi.fn(async () => {
      throw new Error("not available");
    });
    await expect(initializeCapacitorSystemBars(statusBar)).resolves.toMatchObject({
      ok: false,
      operation: "system_bars",
    });
  });
});
