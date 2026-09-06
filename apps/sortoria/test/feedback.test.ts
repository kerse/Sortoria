import { describe, expect, it } from "vitest";
import { createFeedbackController, feedbackPlan } from "../src/features/feedback/index.js";
import type {
  AudioPort,
  HapticsPort,
  LifecyclePort,
  LifecycleState,
} from "../src/platform/ports/index.js";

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
      for (const listener of listeners) listener(state);
    },
  };
}

function ports() {
  const audioCues: string[] = [];
  const hapticCues: string[] = [];
  let stops = 0;
  const audio: AudioPort = {
    play: async (cue) => {
      audioCues.push(cue);
      return { ok: true, value: undefined };
    },
    stopAll: () => {
      stops += 1;
    },
  };
  const haptics: HapticsPort = {
    pulse: async (cue) => {
      hapticCues.push(cue);
      return { ok: true, value: undefined };
    },
  };
  return { audio, audioCues, haptics, hapticCues, stops: () => stops };
}

describe("application feedback", () => {
  it("uses a softer contact for careful placement and follows landing intensity", () => {
    const soft = feedbackPlan({ type: "card_dropped", impact: 0 });
    const hard = feedbackPlan({ type: "card_dropped", impact: 1 });
    expect(soft.haptic).toBe("card_drop_selection");
    expect(hard.haptic).toBe("card_drop_light");
    expect(soft.volume).toBeLessThan(hard.volume ?? 0);
  });

  it("merges near-simultaneous contacts without delaying the next quick throw", () => {
    const platform = ports();
    let now = 0;
    const feedback = createFeedbackController({
      ...platform,
      lifecycle: lifecycle("active"),
      now: () => now,
      settings: () => ({ soundEnabled: true, hapticsEnabled: true }),
    });
    feedback.notify({ type: "card_dropped", impact: 0.8 });
    now = 10;
    feedback.notify({ type: "card_dropped", impact: 0.8 });
    feedback.notify({ type: "card_lifted" });
    expect(platform.hapticCues).toEqual(["card_drop_light"]);
    now = 80;
    feedback.notify({ type: "card_dropped", impact: 0.8 });
    expect(platform.hapticCues).toEqual(["card_drop_light", "card_drop_light"]);
    expect(platform.audioCues.filter((cue) => cue === "card_drop")).toHaveLength(2);
  });
  it("maps domain and UI events to the minimal approved cue vocabulary", () => {
    expect(feedbackPlan({ type: "card_lifted" })).toMatchObject({
      audio: "card_lift",
      haptic: "card_lift_selection",
    });
    expect(feedbackPlan({ type: "drop_target_entered" })).toEqual({
      haptic: "drop_target_selection",
      cooldownMs: 120,
    });
    expect(feedbackPlan({ type: "check_incorrect" })).toMatchObject({
      audio: "check_incorrect",
      haptic: "check_incorrect",
    });
    expect(feedbackPlan({ type: "level_completed" })).toMatchObject({
      audio: "level_success",
      haptic: "level_success",
    });
  });

  it("applies current mute settings before every cue and never queues calls", () => {
    const platform = ports();
    const appLifecycle = lifecycle("active");
    let now = 1_000;
    let settings = { soundEnabled: false, hapticsEnabled: true };
    const feedback = createFeedbackController({
      audio: platform.audio,
      haptics: platform.haptics,
      lifecycle: appLifecycle,
      settings: () => settings,
      now: () => now,
    });
    feedback.notify({ type: "card_lifted" });
    expect(platform.audioCues).toEqual([]);
    expect(platform.hapticCues).toEqual(["card_lift_selection"]);
    settings = { soundEnabled: true, hapticsEnabled: false };
    now += 100;
    feedback.notify({ type: "card_lifted" });
    feedback.notify({ type: "card_lifted" });
    expect(platform.audioCues).toEqual(["card_lift"]);
    expect(platform.hapticCues).toEqual(["card_lift_selection"]);
  });

  it("rate limits noisy target changes and stops audio in background", () => {
    const platform = ports();
    const appLifecycle = lifecycle("active");
    let now = 10;
    const feedback = createFeedbackController({
      audio: platform.audio,
      haptics: platform.haptics,
      lifecycle: appLifecycle,
      settings: () => ({ soundEnabled: true, hapticsEnabled: true }),
      now: () => now,
    });
    feedback.notify({ type: "drop_target_entered" });
    now += 40;
    feedback.notify({ type: "drop_target_entered" });
    now += 120;
    feedback.notify({ type: "drop_target_entered" });
    expect(platform.hapticCues).toEqual(["drop_target_selection", "drop_target_selection"]);
    appLifecycle.set("background");
    expect(platform.stops()).toBe(1);
    feedback.notify({ type: "level_completed" });
    expect(platform.audioCues).toEqual([]);
    appLifecycle.set("active");
    feedback.notify({ type: "level_completed" });
    expect(platform.audioCues).toEqual(["level_success"]);
    feedback.dispose();
    expect(platform.stops()).toBe(2);
  });

  it("supports QA card haptic styles and a true off profile", () => {
    const platform = ports();
    const appLifecycle = lifecycle("active");
    let profile = {
      lift: "off",
      dropTarget: "off",
      drop: "off",
      cooldownMs: 0,
    } as const;
    const feedback = createFeedbackController({
      audio: platform.audio,
      haptics: platform.haptics,
      lifecycle: appLifecycle,
      settings: () => ({ soundEnabled: false, hapticsEnabled: true }),
      hapticProfile: () => profile,
    });
    feedback.notify({ type: "card_lifted" });
    feedback.notify({ type: "drop_target_entered" });
    feedback.notify({ type: "card_dropped" });
    expect(platform.hapticCues).toEqual([]);
    profile = { lift: "light", dropTarget: "selection", drop: "medium", cooldownMs: 0 };
    feedback.notify({ type: "card_lifted" });
    feedback.notify({ type: "drop_target_entered" });
    feedback.notify({ type: "card_dropped" });
    expect(platform.hapticCues).toEqual([
      "card_lift_light",
      "drop_target_selection",
      "card_drop_medium",
    ]);
  });
});
