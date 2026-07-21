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
  it("maps domain and UI events to the minimal approved cue vocabulary", () => {
    expect(feedbackPlan({ type: "card_lifted" })).toMatchObject({
      audio: "card_lift",
      haptic: "card_lift",
    });
    expect(feedbackPlan({ type: "drop_target_entered" })).toEqual({
      haptic: "drop_target",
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
    expect(platform.hapticCues).toEqual(["card_lift"]);
    settings = { soundEnabled: true, hapticsEnabled: false };
    now += 100;
    feedback.notify({ type: "card_lifted" });
    feedback.notify({ type: "card_lifted" });
    expect(platform.audioCues).toEqual(["card_lift"]);
    expect(platform.hapticCues).toEqual(["card_lift"]);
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
    expect(platform.hapticCues).toEqual(["drop_target", "drop_target"]);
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
});
