import { createContentAssetResolver } from "./content-assets.js";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { ContentManifest, LevelDefinition, LocalizationKey } from "@sortoria/game-contracts";
import {
  createSession,
  decodeProgress,
  encodeProgress,
  type ContentIdPolicy,
} from "@sortoria/game-core";
import manifestSource from "@sortoria/game-content/content/manifest.json";
import levelSource from "@sortoria/game-content/content/levels/edible_or_not.json";
import stringsSource from "@sortoria/game-content/content/locales/en.json";
import progressPolicySource from "@sortoria/game-content/content/progress-policy.json";
import { createGameplayController, createGameplayView } from "../features/gameplay/index.js";
import {
  createCapacitorBackPort,
  createCapacitorLifecyclePort,
  initializeCapacitorSystemBars,
} from "../platform/capacitor/index.js";
import { loadWithMemoryFallback } from "../platform/persistence.js";
import { createBrowserLifecyclePort, createBrowserProgressStore } from "../platform/web/index.js";
import { createWebFeedbackRuntime } from "./feedback-runtime.js";
import { bindNativeRootBack } from "./native-back.js";
import { loadBrowserSettingsRuntime } from "./settings-runtime.js";
import {
  createCardInteractionProfileRuntime,
  QA_CARD_INTERACTION_PROFILE,
} from "./card-interaction-profile.js";

const manifest = manifestSource as ContentManifest;
const level = levelSource as LevelDefinition;
const strings = stringsSource as Readonly<Record<string, string>>;
const progressPolicy = progressPolicySource as ContentIdPolicy;

export async function startProductionGameplay(
  environment: Readonly<{ document: Document; window: Window }>,
): Promise<void> {
  const { document, window } = environment;
  const root = document.querySelector<HTMLElement>("#gameplay-root");
  if (!root) throw new Error("Missing production gameplay root");
  document.documentElement.lang = manifest.defaultLocale;

  const native = Capacitor.isNativePlatform();
  const qaMode = import.meta.env.MODE === "native-qa";
  if (native && qaMode) {
    const launch = await App.getLaunchUrl();
    if (launch?.url.startsWith("sortoria-qa://stress")) {
      window.location.replace("./spike.html?autorun=1");
      return;
    }
  }
  if (native) await initializeCapacitorSystemBars();
  const lifecycle = native
    ? createCapacitorLifecyclePort(document)
    : createBrowserLifecyclePort(document, window);

  const settingsRuntime = await loadBrowserSettingsRuntime(
    window.localStorage,
    "sortoria.settings",
  );
  const interactionProfiles = createCardInteractionProfileRuntime(
    qaMode ? window.localStorage : undefined,
    "sortoria.qa.card-interaction.v5",
    qaMode ? QA_CARD_INTERACTION_PROFILE : undefined,
  );
  const feedback = createWebFeedbackRuntime({
    document,
    window,
    settings: () => settingsRuntime.settings.current(),
    hapticProfile: () => interactionProfiles.current().haptics,
    audioSources: {},
    lifecycle,
  });
  const progressStore = createBrowserProgressStore(window.localStorage, "sortoria.progress");
  const progressLoad = await loadWithMemoryFallback(progressStore, (stored) =>
    decodeProgress(stored, manifest, progressPolicy),
  );
  const controller = createGameplayController({
    level,
    manifest,
    seed: 17,
    progress: progressLoad.value,
    session: createSession(level, 17),
  });
  let completionSaved = false;
  controller.subscribe((model) => {
    if (model.status !== "completed" || completionSaved) return;
    completionSaved = true;
    if (progressLoad.writePolicy === "allow")
      void progressStore.save(encodeProgress(model.progress, manifest));
  });

  const view = createGameplayView({
    document,
    mount: root,
    level,
    controller,
    resolveAsset: createContentAssetResolver(manifest),
    localize: (key: LocalizationKey) => strings[key] ?? key,
    accessibleMove: { enabled: (model) => model.status !== "completed" },
    feedback,
    lifecycle,
    dragProfile: () => interactionProfiles.current().drag,
    explanationPolicy: (model, currentLevel) =>
      model.status === "completed"
        ? currentLevel.cards.map(({ explanationKey }) => explanationKey)
        : [],
    copy: {
      tableLabel: "Sorting table",
      trayLabel: "Cards",
      incorrectLabel: "Needs another place",
      checkLabel: "Check",
      incompleteStatus: (count) => `${count} card${count === 1 ? "" : "s"} left to place.`,
      readyStatus: "Ready to check.",
      correctionStatus: (count) =>
        `${count} card${count === 1 ? " needs" : "s need"} another place.`,
      completedStatus: "Level complete.",
      resultHeading: "Level complete",
      currentChecks: (checks) => `Checks: ${checks}.`,
      bestChecks: (checks) => `Best: ${checks}.`,
      replayLabel: "Replay",
      moveActionLabel: "Activate to move",
      moveHeading: (card) => `Move ${card}`,
      movedStatus: (card, destination) => `${card} moved to ${destination}.`,
      cancelMoveLabel: "Cancel",
      explanationsLabel: "Explanations",
    },
  });

  if (import.meta.env.MODE !== "native") {
    const debug = document.createElement("a");
    debug.href = "./debug.html";
    debug.textContent = "Тестовые уровни ↗";
    debug.dataset.testid = "open-debug-levels";
    debug.style.cssText = "padding:0.5rem;color:inherit;font-size:0.75rem";
    root.querySelector(".gameplay__controls")?.append(debug);
  }

  if (qaMode) {
    const { mountCardInteractionQaPanel } = await import("./card-interaction-qa.js");
    mountCardInteractionQaPanel(document, interactionProfiles);
  }

  if (native) {
    bindNativeRootBack(
      createCapacitorBackPort(),
      view,
      () => App.exitApp(),
      () => feedback.notify({ type: "ui_back" }),
    );
  }
}
