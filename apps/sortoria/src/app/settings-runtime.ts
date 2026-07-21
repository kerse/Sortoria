import { decodeSettings, encodeSettings, type Settings } from "@sortoria/game-core";
import { createSettingsController, type SettingsController } from "../features/settings/index.js";
import { loadWithMemoryFallback } from "../platform/persistence.js";
import type { PlatformResult } from "../platform/ports/index.js";
import { createBrowserProgressStore } from "../platform/web/index.js";

export type BrowserSettingsRuntime = Readonly<{
  settings: SettingsController;
  clear(): Promise<PlatformResult<void>>;
}>;

export async function loadBrowserSettingsRuntime(
  storage: Storage,
  namespace = "sortoria.settings",
): Promise<BrowserSettingsRuntime> {
  const store = createBrowserProgressStore(storage, namespace);
  const loaded = await loadWithMemoryFallback(store, decodeSettings);
  const settings = createSettingsController({
    initial: loaded.value,
    save: (next: Settings) =>
      loaded.writePolicy === "preserve_existing"
        ? Promise.resolve({
            ok: false,
            kind: "unavailable",
            operation: "save",
          } as const)
        : store.save(encodeSettings(next)),
  });
  return { settings, clear: () => store.clear() };
}
