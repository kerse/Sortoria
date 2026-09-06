import type { Settings } from "@sortoria/game-core";
import { cardAudioSources } from "./card-audio.js";
import { Capacitor } from "@capacitor/core";
import {
  createFeedbackController,
  type CardHapticProfile,
  type FeedbackController,
} from "../features/feedback/index.js";
import type { AudioPort, HapticsPort, LifecyclePort } from "../platform/ports/index.js";
import {
  createCapacitorHapticsPort,
  createCapacitorLifecyclePort,
} from "../platform/capacitor/index.js";
import {
  createBrowserHapticsPort,
  createBrowserLifecyclePort,
  createHtmlAudioPort,
} from "../platform/web/index.js";

export function createWebFeedbackRuntime(
  options: Readonly<{
    document: Document;
    window: Window;
    settings(): Pick<Settings, "soundEnabled" | "hapticsEnabled">;
    hapticProfile?: (() => CardHapticProfile) | undefined;
    audioSources: Readonly<Record<string, string>>;
    lifecycle?: LifecyclePort;
    onCue?(kind: "audio" | "haptic", cue: string): void;
  }>,
): FeedbackController {
  const browserAudio = createHtmlAudioPort({ ...cardAudioSources(), ...options.audioSources });
  const native = Capacitor.isNativePlatform();
  const platformHaptics = native
    ? createCapacitorHapticsPort()
    : createBrowserHapticsPort(options.window.navigator);
  const audio: AudioPort = {
    play(cue, playback) {
      options.onCue?.("audio", cue);
      return browserAudio.play(cue, playback);
    },
    stopAll: () => browserAudio.stopAll(),
  };
  const haptics: HapticsPort = {
    pulse(cue) {
      options.onCue?.("haptic", cue);
      return platformHaptics.pulse(cue);
    },
  };
  return createFeedbackController({
    audio,
    haptics,
    lifecycle:
      options.lifecycle ??
      (native
        ? createCapacitorLifecyclePort(options.document)
        : createBrowserLifecyclePort(options.document, options.window)),
    settings: options.settings,
    hapticProfile: options.hapticProfile,
  });
}
