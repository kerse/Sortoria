import type {
  AudioCue,
  FeedbackController,
  FeedbackControllerOptions,
  FeedbackEvent,
  HapticCue,
} from "./types.js";
import { BASELINE_CARD_HAPTIC_PROFILE, type CardHapticProfile } from "./types.js";

type CuePlan = Readonly<{
  audio?: AudioCue;
  haptic?: HapticCue;
  volume?: number;
  cooldownMs: number;
}>;

const cuePlans: Readonly<Record<FeedbackEvent["type"], CuePlan>> = {
  card_lifted: { audio: "card_lift", cooldownMs: 90 },
  drop_target_entered: { cooldownMs: 120 },
  card_dropped: { audio: "card_drop", cooldownMs: 90 },
  card_returned: { audio: "card_return", haptic: "card_return", cooldownMs: 120 },
  check_incorrect: { audio: "check_incorrect", haptic: "check_incorrect", cooldownMs: 500 },
  level_completed: { audio: "level_success", haptic: "level_success", cooldownMs: 800 },
  ui_confirmed: { audio: "ui_confirm", haptic: "ui_confirm", cooldownMs: 120 },
  ui_back: { audio: "ui_back", cooldownMs: 120 },
};

function cardHapticCue(event: FeedbackEvent, profile: CardHapticProfile): HapticCue | undefined {
  if (event.type === "card_lifted")
    return profile.lift === "off" ? undefined : `card_lift_${profile.lift}`;
  if (event.type === "drop_target_entered")
    return profile.dropTarget === "off" ? undefined : "drop_target_selection";
  if (event.type === "card_dropped") {
    if (profile.drop === "off") return undefined;
    const style = event.impact !== undefined && event.impact < 0.35 ? "selection" : profile.drop;
    return `card_drop_${style}`;
  }
  return undefined;
}

export function feedbackPlan(
  event: FeedbackEvent,
  hapticProfile: CardHapticProfile = BASELINE_CARD_HAPTIC_PROFILE,
): CuePlan {
  const plan = cuePlans[event.type];
  const cardCue = cardHapticCue(event, hapticProfile);
  if (
    event.type !== "card_lifted" &&
    event.type !== "drop_target_entered" &&
    event.type !== "card_dropped"
  )
    return plan;
  return {
    ...plan,
    ...(cardCue ? { haptic: cardCue } : {}),
    ...(event.type === "card_dropped" && event.impact !== undefined
      ? { volume: 0.35 + 0.4 * Math.max(0, Math.min(1, event.impact)) }
      : {}),
    cooldownMs: hapticProfile.cooldownMs,
  };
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
      const plan = feedbackPlan(event, options.hapticProfile?.() ?? BASELINE_CARD_HAPTIC_PROFILE);
      const settings = options.settings();
      const cardEvent =
        event.type === "card_lifted" ||
        event.type === "card_dropped" ||
        event.type === "drop_target_entered";
      if (
        settings.soundEnabled &&
        plan.audio &&
        allowed(`audio:${plan.audio}`, cardEvent ? Math.min(45, plan.cooldownMs) : plan.cooldownMs)
      )
        void options.audio.play(
          plan.audio,
          plan.volume === undefined ? undefined : { volume: plan.volume },
        );
      if (
        settings.hapticsEnabled &&
        plan.haptic &&
        allowed(
          `haptic:${event.type}`,
          cardEvent ? Math.min(65, plan.cooldownMs) : plan.cooldownMs,
        ) &&
        (!cardEvent || allowed("haptic:card-contact", Math.min(35, plan.cooldownMs)))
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
