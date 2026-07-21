import type {
  AudioCue,
  FeedbackController,
  FeedbackControllerOptions,
  FeedbackEvent,
  HapticCue,
} from "./types.js";

type CuePlan = Readonly<{
  audio?: AudioCue;
  haptic?: HapticCue;
  cooldownMs: number;
}>;

const cuePlans: Readonly<Record<FeedbackEvent["type"], CuePlan>> = {
  card_lifted: { audio: "card_lift", haptic: "card_lift", cooldownMs: 90 },
  drop_target_entered: { haptic: "drop_target", cooldownMs: 120 },
  card_dropped: { audio: "card_drop", haptic: "card_drop", cooldownMs: 90 },
  card_returned: { audio: "card_return", haptic: "card_return", cooldownMs: 120 },
  check_incorrect: { audio: "check_incorrect", haptic: "check_incorrect", cooldownMs: 500 },
  level_completed: { audio: "level_success", haptic: "level_success", cooldownMs: 800 },
  ui_confirmed: { audio: "ui_confirm", haptic: "ui_confirm", cooldownMs: 120 },
  ui_back: { audio: "ui_back", cooldownMs: 120 },
};

export function feedbackPlan(event: FeedbackEvent): CuePlan {
  return cuePlans[event.type];
}

export function createFeedbackController(options: FeedbackControllerOptions): FeedbackController {
  const now = options.now ?? (() => performance.now());
  const lastPlayed = new Map<string, number>();
  let active = options.lifecycle.current() === "active";
  let disposed = false;
  const unsubscribe = options.lifecycle.subscribe((state) => {
    active = state === "active";
    if (!active) options.audio.stopAll();
  });

  const allowed = (key: string, cooldownMs: number): boolean => {
    const timestamp = now();
    const previous = lastPlayed.get(key);
    if (previous !== undefined && timestamp - previous < cooldownMs) return false;
    lastPlayed.set(key, timestamp);
    return true;
  };

  return {
    notify(event) {
      if (disposed || !active) return;
      const plan = feedbackPlan(event);
      const settings = options.settings();
      if (settings.soundEnabled && plan.audio && allowed(`audio:${plan.audio}`, plan.cooldownMs))
        void options.audio.play(plan.audio);
      if (
        settings.hapticsEnabled &&
        plan.haptic &&
        allowed(`haptic:${plan.haptic}`, plan.cooldownMs)
      )
        void options.haptics.pulse(plan.haptic);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      options.audio.stopAll();
    },
  };
}
