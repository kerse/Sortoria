import type { Settings } from "@sortoria/game-core";
import type { PlatformResult } from "../../platform/ports/index.js";

export interface SettingsController {
  current(): Settings;
  update(next: Settings): Promise<PlatformResult<void>>;
  subscribe(listener: (settings: Settings) => void): () => void;
}

export function createSettingsController(
  options: Readonly<{
    initial: Settings;
    save(settings: Settings): Promise<PlatformResult<void>>;
  }>,
): SettingsController {
  let settings: Settings = options.initial;
  const listeners = new Set<(settings: Settings) => void>();
  return {
    current: () => settings,
    async update(next) {
      settings = next;
      for (const listener of listeners) listener(settings);
      return options.save(settings);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export async function initializeSettingsBeforeFeatures<T>(
  options: Readonly<{
    load(): Promise<Settings>;
    apply(settings: Settings): void;
    start(settings: Settings): T;
  }>,
): Promise<T> {
  const settings = await options.load();
  options.apply(settings);
  return options.start(settings);
}
