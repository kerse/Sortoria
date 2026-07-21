import type { Settings } from "@sortoria/game-core";
import type { AudioPort, HapticsPort, LifecyclePort } from "../../platform/ports/index.js";

export type FeedbackEvent =
  | Readonly<{ type: "card_lifted" }>
  | Readonly<{ type: "drop_target_entered" }>
  | Readonly<{ type: "card_dropped" }>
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
  | "card_lift"
  | "drop_target"
  | "card_drop"
  | "card_return"
  | "check_incorrect"
  | "level_success"
  | "ui_confirm";

export type FeedbackSettings = Pick<Settings, "soundEnabled" | "hapticsEnabled">;

export interface FeedbackPort {
  notify(event: FeedbackEvent): void;
}

export type FeedbackControllerOptions = Readonly<{
  audio: AudioPort;
  haptics: HapticsPort;
  lifecycle: LifecyclePort;
  settings(): FeedbackSettings;
  now?: () => number;
}>;

export interface FeedbackController extends FeedbackPort {
  dispose(): void;
}
