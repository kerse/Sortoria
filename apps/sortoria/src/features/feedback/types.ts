import type { Settings } from "@sortoria/game-core";
import type { AudioPort, HapticsPort, LifecyclePort } from "../../platform/ports/index.js";

export type FeedbackEvent =
  | Readonly<{ type: "card_lifted" }>
  | Readonly<{ type: "drop_target_entered" }>
  | Readonly<{ type: "card_dropped"; impact?: number }>
  | Readonly<{ type: "card_returned" }>
  | Readonly<{ type: "check_incorrect" }>
  | Readonly<{ type: "level_completed" }>
  | Readonly<{ type: "ui_confirmed" }>
  | Readonly<{ type: "ui_back" }>;

export type AudioCue =
  | "card_lift"
  | "card_drop"
  | "card_return"
  | "check_incorrect"
  | "level_success"
  | "ui_confirm"
  | "ui_back";

export type HapticCue =
  | "card_lift_selection"
  | "card_lift_light"
  | "drop_target_selection"
  | "card_drop_selection"
  | "card_drop_light"
  | "card_drop_medium"
  | "card_return"
  | "check_incorrect"
  | "level_success"
  | "ui_confirm";

export type FeedbackSettings = Pick<Settings, "soundEnabled" | "hapticsEnabled">;

export type CardHapticProfile = Readonly<{
  lift: "off" | "selection" | "light";
  dropTarget: "off" | "selection";
  drop: "off" | "selection" | "light" | "medium";
  cooldownMs: number;
}>;

export const BASELINE_CARD_HAPTIC_PROFILE: CardHapticProfile = Object.freeze({
  lift: "selection",
  dropTarget: "selection",
  drop: "light",
  cooldownMs: 120,
});

export interface FeedbackPort {
  notify(event: FeedbackEvent): void;
}

export type FeedbackControllerOptions = Readonly<{
  audio: AudioPort;
  haptics: HapticsPort;
  lifecycle: LifecyclePort;
  settings(): FeedbackSettings;
  hapticProfile?: (() => CardHapticProfile) | undefined;
  now?: () => number;
}>;

export interface FeedbackController extends FeedbackPort {
  dispose(): void;
}
