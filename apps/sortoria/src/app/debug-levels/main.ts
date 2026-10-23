import { createPileLayout } from "./pile-layout.js";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  createProgress,
  createSession,
  decodeProgress,
  encodeProgress,
  type SessionState,
} from "@sortoria/game-core";
import type { LevelDefinition } from "@sortoria/game-contracts";
import {
  createGameplayController,
  createGameplayView,
  type GameplayView,
} from "../../features/gameplay/index.js";
import { createBrowserLifecyclePort } from "../../platform/web/index.js";
import {
  createCapacitorBackPort,
  createCapacitorLifecyclePort,
  initializeCapacitorSystemBars,
} from "../../platform/capacitor/index.js";
import {
  createCardInteractionProfileRuntime,
  QA_CARD_INTERACTION_PROFILE,
} from "../card-interaction-profile.js";
import { bindNativeRootBack } from "../native-back.js";
import { DEBUG_RULERS } from "./catalog.js";
import {
  ALL_DEBUG_LEVELS as DEBUG_LEVELS,
  PLAYTEST_MANIFEST as DEBUG_MANIFEST,
  PLAYTEST_STRINGS as DEBUG_STRINGS,
  DEBUG_TOPICS,
  levelsForTopic,
  topicForLevel,
  type DebugTopic,
} from "./collections.js";
import { tokenAsset } from "./token-art.js";
import "../../theme.css";
import "./debug-levels.css";

const mount = document.querySelector<HTMLElement>("#debug-root");
if (!mount) throw new Error("Missing debug-level root");
const root: HTMLElement = mount;
const native = Capacitor.isNativePlatform();
if (native) await initializeCapacitorSystemBars();
const lifecycle = native
  ? createCapacitorLifecyclePort(document)
  : createBrowserLifecyclePort(document, window);
const assetUrls = import.meta.glob<string>("./assets/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const asset = (id: string): string | undefined =>
  tokenAsset(id) ?? assetUrls[`./assets/${id.replace(/^debug_/, "")}.png`];
const localize = (key: string): string => DEBUG_STRINGS[key] ?? key;
const storageKey = "sortoria.debug.rulers.progress.v1";
let progress = createProgress(DEBUG_MANIFEST);
try {
  const decoded = decodeProgress(
    JSON.parse(localStorage.getItem(storageKey) ?? "null"),
    DEBUG_MANIFEST,
  );
  progress = decoded.ok ? decoded.value : decoded.fallback;
} catch {
  /* Debug gameplay remains available without storage. */
}
const profiles = createCardInteractionProfileRuntime(
  window.localStorage,
  "sortoria.debug.rulers.physics.v1",
  {
    ...QA_CARD_INTERACTION_PROFILE,
    drag: { ...QA_CARD_INTERACTION_PROFILE.drag, rotationEnabled: false },
  },
);
// Older saved debug settings predate the rotation switch.
if (profiles.current().drag.rotationEnabled === undefined)
  profiles.update({
    ...profiles.current(),
    drag: { ...profiles.current().drag, rotationEnabled: false },
  });
let game: GameplayView | undefined;
let unsubscribe: (() => void) | undefined;
const sessions = new Map<string, SessionState>();
let currentController: ReturnType<typeof createGameplayController> | undefined;
let currentLevel: LevelDefinition | undefined;

function button(text: string, action: () => void, className = ""): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.className = className;
  b.addEventListener("click", action);
  return b;
}
function text<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  content: string,
  className = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = content;
  element.className = className;
  return element;
}
function portrait(id: string): HTMLImageElement {
  const image = document.createElement("img");
  image.src = asset(`debug_${id}`) ?? "";
  image.alt = DEBUG_RULERS.find((ruler) => ruler.id === id)?.name ?? "";
  image.draggable = false;
  return image;
}
function navigate(route: string): void {
  window.location.hash = route;
}
function leaveGame(): void {
  if (currentController && currentLevel)
    sessions.set(currentLevel.id, currentController.model().session);
  game?.dispose();
  unsubscribe?.();
  game = undefined;
  unsubscribe = undefined;
  currentController = undefined;
  currentLevel = undefined;
}
function frame(): { header: HTMLElement; content: HTMLElement } {
  leaveGame();
  root.replaceChildren();
  document.body.classList.add("debug-library");
  const header = document.createElement("header");
  header.className = "debug-header";
  const logo = button("sortoria", () => navigate(""), "debug-logo");
  logo.setAttribute("aria-label", "Sortoria — темы");
  header.append(logo, text("span", "ПЕСОЧНИЦА", "debug-badge"));
  const content = document.createElement("main");
  content.className = "debug-content";
  root.append(header, content);
  return { header, content };
}
function showLibrary(topic?: DebugTopic): void {
  const { header, content } = frame();
  if (topic) header.append(button("← Все темы", () => navigate(""), "debug-back"));
  else {
    const production = document.createElement("a");
    production.href = "./index.html";
    production.textContent = "Основная игра ↗";
    production.className = "debug-back";
    header.append(production);
  }
  const topicLevels = topic ? levelsForTopic(topic) : [];
  content.append(
    text(
      "p",
      topic ? `${topic.eyebrow} · ЗАДАНИЙ: ${topicLevels.length}` : "ВЫБЕРИ ТЕМУ",
      "debug-eyebrow",
    ),
    text("h1", topic?.title ?? "У каждой фишки есть своё место."),
    text(
      "p",
      topic?.description ?? "Выбери тему, возьми фишку и найди для неё правильную группу.",
      "debug-intro",
    ),
  );
  if (!topic) {
    const topics = document.createElement("div");
    topics.className = "debug-topics";
    for (const [index, collection] of DEBUG_TOPICS.entries()) {
      const category = button("", () => navigate(collection.id), "debug-topic");
      category.dataset.testid = `debug-topic-${collection.id}`;
      category.dataset.topic = collection.id;
      const description = document.createElement("span");
      const levels = levelsForTopic(collection);
      description.append(
        text("span", `0${index + 1} / ${collection.eyebrow}`, "debug-eyebrow"),
        text("h2", collection.title),
        text("p", collection.description),
        text("span", `Заданий: ${levels.length}     Открыть тему →`, "debug-topic-action"),
      );
      const collage = document.createElement("span");
      collage.className = "debug-collage";
      collage.setAttribute("aria-hidden", "true");
      for (const id of collection.preview) {
        const image = document.createElement("img");
        image.src = asset(collection.id === "rulers" ? `debug_${id}` : id) ?? "";
        image.alt = "";
        collage.append(image);
      }
      category.append(description, collage);
      topics.append(category);
    }
    content.append(
      topics,
      text(
        "p",
        "Тестовые задания · Два или три поля · Можно экспериментировать с физикой",
        "debug-footnote",
      ),
    );
    return;
  }
  const gallery = document.createElement("div");
  gallery.className = topic.id === "rulers" ? "debug-portrait-gallery" : "debug-token-gallery";
  if (topic.id === "rulers") {
    for (const ruler of DEBUG_RULERS) {
      const figure = document.createElement("figure");
      figure.append(portrait(ruler.id));
      gallery.append(figure);
    }
  } else {
    gallery.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 9; index += 1) {
      const image = document.createElement("img");
      image.src = asset(topic.preview[index % 3] ?? "") ?? "";
      image.alt = "";
      gallery.append(image);
    }
  }
  content.append(gallery);
  const levels = document.createElement("div");
  levels.className = "debug-level-grid";
  for (const [index, level] of topicLevels.entries()) {
    const card = button("", () => navigate(level.id), "debug-level");
    card.dataset.testid = level.id;
    card.append(
      text("span", `0${index + 1}`, "debug-level-number"),
      text("h2", localize(level.titleKey)),
      text("p", localize(level.subtitleKey ?? "")),
      text(
        "span",
        `${level.cards.length} фишек · ${level.categories.length} поля · ${progress.bestResults[level.id] ? "Пройден ✓" : "Начать →"}`,
        "debug-topic-action",
      ),
    );
    levels.append(card);
  }
  content.append(levels);
}
function showGame(level: LevelDefinition): void {
  const { header, content } = frame();
  currentLevel = level;
  const topic = topicForLevel(level);
  const dense = topic.id !== "rulers";
  root.dataset.dense = String(dense);
  root.dataset.topic = topic.id;
  document.body.classList.remove("debug-library");
  document.body.classList.add("debug-playing");
  header.append(button("← Уровни", () => navigate(topic.id), "debug-back"));
  const heading = text("div", localize(level.subtitleKey ?? level.titleKey), "debug-game-title");
  header.append(heading);
  const controls = document.createElement("div");
  controls.className = "debug-physics";
  const label = text("label", "Края мира ");
  const mode = document.createElement("select");
  mode.setAttribute("aria-label", "Края мира");
  for (const [value, name] of [
    ["return", "Возврат"],
    ["bounce", "Отскок"],
  ]) {
    const option = document.createElement("option");
    option.value = value ?? "return";
    option.textContent = name ?? "";
    mode.append(option);
  }
  mode.value = profiles.current().drag.boundaryMode ?? "return";
  mode.addEventListener("change", () =>
    profiles.update({
      ...profiles.current(),
      drag: {
        ...profiles.current().drag,
        boundaryMode: mode.value === "bounce" ? "bounce" : "return",
      },
    }),
  );
  label.append(mode);
  controls.append(label);
  const rotationLabel = text("label", "Вращение", "debug-rotation");
  const rotation = document.createElement("input");
  rotation.type = "checkbox";
  rotation.setAttribute("aria-label", dense ? "Вращение фишек" : "Вращение портретов");
  rotation.checked = profiles.current().drag.rotationEnabled === true;
  rotation.addEventListener("change", () => {
    profiles.update({
      ...profiles.current(),
      drag: { ...profiles.current().drag, rotationEnabled: rotation.checked },
    });
    render();
  });
  rotationLabel.prepend(rotation);
  controls.append(rotationLabel);
  const returnLabel = text("label", "Выпрямлять", "debug-rotation");
  const straighten = document.createElement("input");
  straighten.type = "checkbox";
  straighten.setAttribute("aria-label", "Выпрямлять после броска");
  straighten.checked = profiles.current().drag.rotationReturnEnabled !== false;
  straighten.disabled = !rotation.checked;
  straighten.addEventListener("change", () => {
    profiles.update({
      ...profiles.current(),
      drag: { ...profiles.current().drag, rotationReturnEnabled: straighten.checked },
    });
    render();
  });
  returnLabel.prepend(straighten);
  controls.append(returnLabel);
  header.append(controls);
  const seed = window.crypto.getRandomValues(new Uint32Array(1))[0] ?? 73;
  const arranged = createPileLayout(createSession(level, seed));
  const controller = createGameplayController({
    level,
    manifest: DEBUG_MANIFEST,
    seed,
    progress,
    session: (() => {
      const session = sessions.get(level.id) ?? arranged;
      const rotating = profiles.current().drag.rotationEnabled === true;
      return {
        ...session,
        layoutProfile: { ...session.layoutProfile, maxRotation: rotating ? 180 : 0 },
        cards: Object.fromEntries(
          Object.entries(session.cards).map(([id, state]) => [
            id,
            { ...state, rotation: rotating ? state.rotation : 0 },
          ]),
        ),
      };
    })(),
  });
  currentController = controller;
  const restart = (): void => {
    sessions.delete(level.id);
    currentController = undefined;
    render();
  };
  header.append(button("Заново", restart, "debug-restart"));
  unsubscribe = controller.subscribe((model) => {
    progress = model.progress;
    if (model.status === "completed") {
      try {
        localStorage.setItem(storageKey, JSON.stringify(encodeProgress(progress, DEBUG_MANIFEST)));
      } catch {
        /* Optional persistence. */
      }
    }
  });
  const topicLevels = levelsForTopic(topic);
  const next = topicLevels[topicLevels.indexOf(level) + 1];
  game = createGameplayView({
    document,
    mount: content,
    level,
    controller,
    localize,
    resolveAsset: asset,
    lifecycle,
    onReplay: restart,
    accessibleMove: { enabled: (model) => model.status !== "completed" },
    dragProfile: () => profiles.current().drag,
    explanationPolicy: (model) =>
      model.status === "completed" && !dense ? level.cards.map((card) => card.explanationKey) : [],
    nextAction: {
      label: next ? "Следующий уровень →" : "К выбору уровней",
      available: (model) => model.status === "completed",
      select: () => navigate(next?.id ?? topic.id),
    },
    copy: {
      tableLabel: localize(level.titleKey),
      trayLabel: dense ? "Переметай фишки в группы" : "Перетащи портреты в группы",
      incorrectLabel: "Попробуй другую группу",
      checkLabel: "Проверить",
      incompleteStatus: (count) => `Осталось распределить: ${count}`,
      readyStatus: "Всё на местах? Проверим.",
      correctionStatus: (count) => `Нужно поправить: ${count}`,
      completedStatus: "Отлично, всё верно!",
      resultHeading: "Порядок наведён!",
      currentChecks: (count) => `Проверок: ${count}.`,
      bestChecks: (count) => `Лучший результат: ${count}.`,
      replayLabel: "Ещё раз",
      moveActionLabel: "Нажми, чтобы выбрать группу",
      moveHeading: (name) => `Куда отправить ${name}?`,
      movedStatus: (name, group) => `${name}: ${group}`,
      cancelMoveLabel: "Отмена",
      explanationsLabel: "Кто есть кто",
    },
  });
}
function render(): void {
  document.body.classList.remove("debug-playing");
  const route = window.location.hash.slice(1);
  const level = DEBUG_LEVELS.find(({ id }) => id === route);
  if (level) showGame(level);
  else showLibrary(DEBUG_TOPICS.find(({ id }) => id === route));
}
function back(): boolean {
  if (game?.back()) return true;
  if (window.location.hash) {
    navigate(currentLevel ? topicForLevel(currentLevel).id : "");
    return true;
  }
  return false;
}
window.addEventListener("hashchange", render);
window.addEventListener("keydown", (event) => {
  if (!event.defaultPrevented && event.key === "Escape" && back()) event.preventDefault();
});
if (native) bindNativeRootBack(createCapacitorBackPort(), { back }, () => App.exitApp());
render();
