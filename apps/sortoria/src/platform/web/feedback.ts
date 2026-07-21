import type { AudioPort, HapticsPort, PlatformResult } from "../ports/index.js";

type AudioElementLike = Readonly<{
  addEventListener?(type: "ended", listener: () => void, options: { once: true }): void;
  pause(): void;
  play(): Promise<void>;
}> & { currentTime: number };

export function createHtmlAudioPort(
  sources: Readonly<Record<string, string>>,
  create: (source: string) => AudioElementLike = (source) => new Audio(source),
): AudioPort {
  const active = new Set<AudioElementLike>();
  return {
    async play(cue): Promise<PlatformResult<void>> {
      const source = sources[cue];
      if (!source) return { ok: true, value: undefined };
      let audio: AudioElementLike | undefined;
      try {
        audio = create(source);
        const created = audio;
        active.add(created);
        created.addEventListener?.("ended", () => active.delete(created), { once: true });
        created.currentTime = 0;
        await created.play();
        return { ok: true, value: undefined };
      } catch (cause) {
        if (audio) active.delete(audio);
        return { ok: false, kind: "unknown", operation: "audio", cause };
      }
    },
    stopAll() {
      for (const audio of active) {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // One broken media element must not prevent lifecycle cleanup of the rest.
        }
      }
      active.clear();
    },
  };
}

type VibrationNavigator = Readonly<{ vibrate?: (pattern: number | number[]) => boolean }>;

const hapticPatterns: Readonly<Record<string, number | number[]>> = {
  card_lift: 8,
  drop_target: 6,
  card_drop: 10,
  card_return: [8, 20, 8],
  check_incorrect: [12, 30, 12],
  level_success: [10, 25, 18],
  ui_confirm: 8,
};

export function createBrowserHapticsPort(navigator: VibrationNavigator): HapticsPort {
  return {
    async pulse(cue) {
      const pattern = hapticPatterns[cue];
      if (!pattern || !navigator.vibrate) return { ok: true, value: undefined };
      try {
        navigator.vibrate(pattern);
        return { ok: true, value: undefined };
      } catch (cause) {
        return { ok: false, kind: "unknown", operation: "haptics", cause };
      }
    },
  };
}
