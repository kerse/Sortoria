import type { ContentManifest, LevelDefinition, LocalizationKey } from "@sortoria/game-contracts";
import { createSession, decodeProgress, encodeProgress } from "@sortoria/game-core";
import { createWebFeedbackRuntime } from "../../app/feedback-runtime.js";
import { loadBrowserSettingsRuntime } from "../../app/settings-runtime.js";
import { loadWithMemoryFallback } from "../../platform/persistence.js";
import {
  createBrowserLifecyclePort,
  createBrowserProgressStore,
} from "../../platform/web/index.js";
import { createGameplayController, createGameplayView } from "./index.js";
import "../../theme.css";

const fixtureParameters = new URLSearchParams(window.location.search);
if (fixtureParameters.get("fontScale") === "2") document.documentElement.style.fontSize = "200%";
const pseudolocale = fixtureParameters.get("pseudo") === "1";
const display = (value: string): string =>
  pseudolocale ? `⟦!! ${value.replace(/[aeiou]/giu, "$&$&")} !!⟧` : value;

const level: LevelDefinition = {
  id: "flow_fixture",
  packId: "flow_pack",
  order: 0,
  titleKey: "levels.flow.title",
  difficulty: 1,
  mode: "single_category",
  categories: [
    { id: "food", titleKey: "categories.food", order: 0 },
    { id: "not_food", titleKey: "categories.not_food", order: 1 },
  ],
  cards: [
    {
      id: "apple",
      titleKey: "cards.apple.title",
      correctCategoryId: "food",
      explanationKey: "cards.apple.explanation",
    },
    {
      id: "stone",
      titleKey: "cards.stone.title",
      correctCategoryId: "not_food",
      explanationKey: "cards.stone.explanation",
    },
  ],
  completionKey: "levels.flow.completion",
};

const manifest: ContentManifest = {
  schemaVersion: 1,
  contentVersion: "flow-fixture-1",
  defaultLocale: "en",
  supportedLocales: ["en"],
  packs: [
    {
      id: "flow_pack",
      order: 0,
      titleKey: "packs.flow.title",
      descriptionKey: "packs.flow.description",
      levelIds: [level.id],
      accessRule: "free",
    },
  ],
  assets: [],
};

const strings: Readonly<Record<string, string>> = {
  "levels.flow.title": "Food or not?",
  "categories.food": "Food",
  "categories.not_food": "Not food",
  "cards.apple.title": "Apple",
  "cards.stone.title": "Stone",
  "cards.apple.explanation": "An apple is edible fruit.",
  "cards.stone.explanation": "A stone is not food.",
  "levels.flow.completion": "Everything is in the right place.",
};

const root = document.querySelector<HTMLElement>("#gameplay-root");
if (!root) throw new Error("Missing gameplay fixture root");
const settingsRuntime = await loadBrowserSettingsRuntime(
  window.localStorage,
  "sortoria.fixture.settings",
);
const lifecycle = createBrowserLifecyclePort(document, window);
const feedback = createWebFeedbackRuntime({
  document,
  window,
  settings: () => settingsRuntime.settings.current(),
  audioSources: {},
  lifecycle,
  onCue(kind, cue) {
    const key = kind === "audio" ? "audioCues" : "hapticCues";
    const recorded = JSON.parse(root.dataset[key] ?? "[]") as string[];
    recorded.push(cue);
    root.dataset[key] = JSON.stringify(recorded);
  },
});
const progressStore = createBrowserProgressStore(window.localStorage, "sortoria.fixture.progress");
const progressLoad = await loadWithMemoryFallback(progressStore, (document) =>
  decodeProgress(document, manifest),
);
root.dataset.progressSource = progressLoad.source;
root.dataset.progressWritePolicy = progressLoad.writePolicy;
if (progressLoad.issue) root.dataset.progressIssue = progressLoad.issue.kind;
root.dataset.progressBest = JSON.stringify(progressLoad.value.bestResults);
const initial = createSession(level, 17);
const apple = initial.cards.apple;
const stone = initial.cards.stone;
if (!apple || !stone) throw new Error("Missing gameplay fixture cards");
const controller = createGameplayController({
  level,
  manifest,
  seed: 17,
  progress: progressLoad.value,
  session: {
    ...initial,
    cards: {
      ...initial.cards,
      apple: {
        ...apple,
        placement: { containerId: "table", x: 1500, y: 2500, z: 0 },
      },
      stone: {
        ...stone,
        placement: { containerId: "table", x: 8500, y: 7500, z: 1 },
      },
    },
  },
});
let savedCompletion = false;
controller.subscribe((model) => {
  if (model.status !== "completed" || savedCompletion) return;
  savedCompletion = true;
  root.dataset.progressBest = JSON.stringify(model.progress.bestResults);
  if (progressLoad.writePolicy === "allow")
    void progressStore.save(encodeProgress(model.progress, manifest));
});
createGameplayView({
  document,
  mount: root,
  level,
  controller,
  localize: (key: LocalizationKey) => display(strings[key] ?? key),
  accessibleMove: { enabled: (model) => model.status !== "completed" },
  feedback,
  lifecycle,
  explanationPolicy: (model, currentLevel) =>
    model.status === "completed"
      ? currentLevel.cards.map(({ explanationKey }) => explanationKey)
      : [],
  nextAction: {
    label: "Next",
    available: (model) => model.status === "completed",
    select: () => {
      root.dataset.nextRequested = "true";
    },
  },
  copy: {
    tableLabel: display("Sorting table"),
    trayLabel: display("Cards"),
    incorrectLabel: display("Needs another place"),
    checkLabel: display("Check"),
    incompleteStatus: (count) => display(`${count} card${count === 1 ? "" : "s"} left to place.`),
    readyStatus: display("Ready to check."),
    correctionStatus: (count) =>
      display(`${count} card${count === 1 ? " needs" : "s need"} another place.`),
    completedStatus: display("Level complete."),
    resultHeading: display("Level complete"),
    currentChecks: (checks) => display(`Checks: ${checks}.`),
    bestChecks: (checks) => display(`Best: ${checks}.`),
    replayLabel: display("Replay"),
    moveActionLabel: display("Activate to move"),
    moveHeading: (card) => display(`Move ${card}`),
    movedStatus: (card, destination) => display(`${card} moved to ${destination}.`),
    cancelMoveLabel: display("Cancel"),
    explanationsLabel: display("Explanations"),
  },
});
