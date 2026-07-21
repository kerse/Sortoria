import { createWebFeedbackRuntime } from "../feedback-runtime.js";
import { loadBrowserSettingsRuntime } from "../settings-runtime.js";
import { createBrowserProgressStore } from "../../platform/web/index.js";
import {
  bindBrowserBack,
  createNavigationController,
  createNavigationView,
  type EntryPolicy,
  type NavigationEffect,
} from "./index.js";
import "../../theme.css";

const parameters = new URLSearchParams(window.location.search);
if (parameters.get("fontScale") === "2") document.documentElement.style.fontSize = "200%";
const firstRun = parameters.get("firstRun") === "1";
const resumeLevelId = parameters.get("resume") ?? undefined;
const policy: EntryPolicy = {
  initialPage: (context) =>
    context.firstRun
      ? { kind: "game", levelId: "first_level" }
      : context.resumeLevelId
        ? { kind: "game", levelId: context.resumeLevelId }
        : { kind: "levels" },
  showContextOnboarding: (context, page) => context.firstRun && page.kind === "game",
};
const navigation = createNavigationController({
  entry: { firstRun, ...(resumeLevelId ? { resumeLevelId } : {}) },
  policy,
});
const settingsRuntime = await loadBrowserSettingsRuntime(
  window.localStorage,
  "sortoria.fixture.settings",
);
const settings = settingsRuntime.settings;
const progressStore = createBrowserProgressStore(window.localStorage, "sortoria.fixture.progress");
document.documentElement.dataset.settingsApplied = "true";
const rootElement = document.querySelector<HTMLElement>("#navigation-root");
if (!rootElement) throw new Error("Missing navigation fixture root");
const root: HTMLElement = rootElement;
const feedback = createWebFeedbackRuntime({
  document,
  window,
  settings: () => settings.current(),
  audioSources: {},
  onCue(kind, cue) {
    const key = kind === "audio" ? "audioCues" : "hapticCues";
    const recorded = JSON.parse(root.dataset[key] ?? "[]") as string[];
    recorded.push(cue);
    root.dataset[key] = JSON.stringify(recorded);
  },
});

function button(label: string, action: () => void, testId: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.dataset.testid = testId;
  element.addEventListener("click", action);
  return element;
}

function handleEffect(effect: NavigationEffect): void {
  if (effect.type === "restart_confirmed") root.dataset.restartConfirmed = "true";
  if (effect.type === "reset_owned_data_confirmed") {
    localStorage.removeItem("sortoria.fixture.progress");
    localStorage.removeItem("sortoria.fixture.settings");
    void progressStore.clear();
    void settingsRuntime.clear();
    root.dataset.resetConfirmed = "true";
  }
  if (effect.type === "exit_requested") root.dataset.exitRequested = "true";
}

createNavigationView({
  document,
  mount: root,
  navigation,
  feedback,
  onEffect: handleEffect,
  copy: {
    onboarding: "Move each card to a category, then check your answer.",
    dismissOnboarding: "Got it",
    settingsHeading: "Settings",
    restartHeading: "Restart level?",
    restartMessage: "Your current layout will be replaced.",
    resetHeading: "Reset progress?",
    resetMessage: "Only Sortoria progress and settings will be removed.",
    confirm: "Confirm",
    cancel: "Cancel",
    close: "Close",
  },
  renderPage(host, page) {
    const heading = document.createElement("h1");
    if (page.kind === "levels") {
      heading.textContent = "Levels";
      host.append(
        heading,
        button("Open first level", () => navigation.openLevel("first_level"), "open-level"),
        button("Settings", () => navigation.openSettings(), "open-settings"),
        button("Reset progress", () => navigation.requestReset(), "request-reset"),
      );
      return;
    }
    heading.textContent = `Level ${page.levelId}`;
    host.append(
      heading,
      button("Levels", () => navigation.openLevels(), "open-levels"),
      button("Settings", () => navigation.openSettings(), "open-settings"),
      button("Restart", () => navigation.requestRestart(true), "request-restart"),
    );
  },
  renderSettings(host) {
    const sound = document.createElement("input");
    sound.type = "checkbox";
    sound.checked = settings.current().soundEnabled;
    sound.setAttribute("aria-label", "Sound");
    sound.addEventListener("change", () => {
      void settings.update({ ...settings.current(), soundEnabled: sound.checked });
    });
    const haptics = document.createElement("input");
    haptics.type = "checkbox";
    haptics.checked = settings.current().hapticsEnabled;
    haptics.setAttribute("aria-label", "Haptics");
    haptics.addEventListener("change", () => {
      void settings.update({ ...settings.current(), hapticsEnabled: haptics.checked });
    });
    host.append(sound, haptics);
  },
});

bindBrowserBack({
  window,
  navigation,
  onEffect: handleEffect,
  onBack: () => feedback.notify({ type: "ui_back" }),
});
