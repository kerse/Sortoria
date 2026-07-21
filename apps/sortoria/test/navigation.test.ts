import { describe, expect, it, vi } from "vitest";
import {
  bindBrowserBack,
  createNavigationController,
  type EntryPolicy,
} from "../src/app/navigation/index.js";
import {
  createSettingsController,
  initializeSettingsBeforeFeatures,
} from "../src/features/settings/index.js";

const directFirstLevelPolicy: EntryPolicy = {
  initialPage: ({ firstRun, resumeLevelId }) =>
    firstRun
      ? { kind: "game", levelId: "first_level" }
      : resumeLevelId
        ? { kind: "game", levelId: resumeLevelId }
        : { kind: "levels" },
  showContextOnboarding: ({ firstRun }, page) => firstRun && page.kind === "game",
};

describe("navigation state machine", () => {
  it("keeps unresolved entry and resume behavior behind an injected policy", () => {
    expect(
      createNavigationController({
        entry: { firstRun: true },
        policy: directFirstLevelPolicy,
      }).state(),
    ).toEqual({
      page: { kind: "game", levelId: "first_level" },
      modal: null,
      contextOnboardingVisible: true,
    });
    expect(
      createNavigationController({
        entry: { firstRun: false, resumeLevelId: "resumed_level" },
        policy: directFirstLevelPolicy,
      }).state().page,
    ).toEqual({ kind: "game", levelId: "resumed_level" });
    expect(
      createNavigationController({
        entry: { firstRun: false },
        policy: directFirstLevelPolicy,
      }).state().page,
    ).toEqual({ kind: "levels" });
  });

  it("orders Back as modal, onboarding, level, then root exit", () => {
    const navigation = createNavigationController({
      entry: { firstRun: true },
      policy: directFirstLevelPolicy,
    });
    navigation.openSettings();
    expect(navigation.back()).toEqual({ type: "none" });
    expect(navigation.state().modal).toBeNull();
    expect(navigation.back()).toEqual({ type: "none" });
    expect(navigation.state().contextOnboardingVisible).toBe(false);
    expect(navigation.back()).toEqual({ type: "none" });
    expect(navigation.state().page).toEqual({ kind: "levels" });
    expect(navigation.back()).toEqual({ type: "exit_requested" });
  });

  it("confirms restart only when state would be lost and scopes reset as an effect", () => {
    const navigation = createNavigationController({
      entry: { firstRun: false },
      policy: directFirstLevelPolicy,
    });
    navigation.openLevel("first_level");
    expect(navigation.requestRestart(false)).toEqual({ type: "restart_confirmed" });
    expect(navigation.state().modal).toBeNull();
    expect(navigation.requestRestart(true)).toEqual({ type: "none" });
    expect(navigation.state().modal).toBe("restart_confirmation");
    expect(navigation.confirmModal()).toEqual({ type: "restart_confirmed" });
    navigation.requestReset();
    expect(navigation.state().modal).toBe("reset_confirmation");
    expect(navigation.confirmModal()).toEqual({ type: "reset_owned_data_confirmed" });
    expect(navigation.state().page).toEqual({ kind: "levels" });
  });

  it("validates routes and publishes only real transitions", () => {
    const navigation = createNavigationController({
      entry: { firstRun: false },
      policy: directFirstLevelPolicy,
    });
    const listener = vi.fn();
    const unsubscribe = navigation.subscribe(listener);
    navigation.openLevels();
    navigation.dismissModal();
    expect(listener).not.toHaveBeenCalled();
    expect(() => navigation.openLevel("../bad")).toThrow("Invalid navigation level ID");
    navigation.openSettings();
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
    navigation.dismissModal();
    expect(listener).toHaveBeenCalledOnce();
  });

  it("binds and disposes browser Back events", () => {
    const events = new EventTarget();
    const window = Object.assign(events, {
      history: { replaceState: vi.fn(), pushState: vi.fn() },
    });
    const navigation = createNavigationController({
      entry: { firstRun: false },
      policy: directFirstLevelPolicy,
    });
    navigation.openLevel("first_level");
    const onEffect = vi.fn();
    const binding = bindBrowserBack({
      window: window as unknown as Window,
      navigation,
      onEffect,
    });
    expect(window.history.replaceState).toHaveBeenCalledOnce();
    expect(window.history.pushState).toHaveBeenCalledOnce();
    navigation.openSettings();
    window.dispatchEvent(new Event("popstate"));
    expect(navigation.state().modal).toBeNull();
    expect(onEffect).toHaveBeenCalledWith({ type: "none" });
    expect(window.history.pushState).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new Event("popstate"));
    expect(navigation.state().page).toEqual({ kind: "levels" });
    expect(window.history.pushState).toHaveBeenCalledTimes(3);
    binding.dispose();
    window.dispatchEvent(new Event("popstate"));
    expect(onEffect).toHaveBeenCalledTimes(2);
  });
});

describe("settings composition", () => {
  it("applies settings before any feature can emit its first cue", async () => {
    const order: string[] = [];
    await initializeSettingsBeforeFeatures({
      load: async () => ({
        soundEnabled: false,
        hapticsEnabled: false,
        reducedMotion: "on",
      }),
      apply: () => order.push("apply"),
      start: () => order.push("start"),
    });
    expect(order).toEqual(["apply", "start"]);
  });

  it("updates in memory even when persistence fails", async () => {
    const controller = createSettingsController({
      initial: { soundEnabled: true, hapticsEnabled: true, reducedMotion: "system" },
      save: async () => ({ ok: false, kind: "quota", operation: "save" }),
    });
    const next = { soundEnabled: false, hapticsEnabled: true, reducedMotion: "on" } as const;
    await expect(controller.update(next)).resolves.toEqual({
      ok: false,
      kind: "quota",
      operation: "save",
    });
    expect(controller.current()).toEqual(next);
  });
});
