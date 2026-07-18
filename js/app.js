import { LEVELS } from "./levels.js";
import { canCheck, checkAnswers, countPlacedCards, createGameState, getCardsInContainer, moveCard, TRAY_ID } from "./game.js";
import { cancelActiveDrag, initializeDragAndDrop } from "./drag.js";
import { renderCardVisual } from "./card-visuals.js";
import { clearProgress, getStorageWarning, loadProgress, projectCompletedLevels, recordCompletion } from "./storage.js";

const SCREENS = Object.freeze({
  START: "start",
  LEVEL_SELECT: "level-select",
  GAME: "game",
  RESULT: "result",
});

let progressDocument = loadProgress();

const appState = {
  screen: SCREENS.START,
  trail: [SCREENS.START],
  levels: LEVELS,
  progress: projectCompletedLevels(progressDocument),
  currentLevel: null,
  notice: "",
  storageWarning: getStorageWarning(),
  animateNextRender: true,
};

const screenElement = document.querySelector("#screen");
const backButton = document.querySelector("#back-button");

const views = {
  [SCREENS.START]: () => `
    <section class="screen-view hero" aria-labelledby="start-title">
      <div class="hero__mark" aria-hidden="true">S</div>
      <p class="eyebrow">A pocket sorting puzzle</p>
      <h1 id="start-title">Sort the world.</h1>
      <p class="lead">Place each card where it belongs. Learn something in under two minutes.</p>
      <button class="primary-button" type="button" data-action="start">Start sorting</button>
    </section>
  `,
  [SCREENS.LEVEL_SELECT]: renderLevelSelect,
  [SCREENS.GAME]: renderGame,
  [SCREENS.RESULT]: () => placeholderView(
    "Round complete",
    "Your result and the next level will appear here.",
    "Back to levels",
    "show-levels",
  ),
};

function placeholderView(title, text, buttonLabel, action) {
  return `
    <section class="screen-view placeholder" aria-labelledby="view-title">
      <p class="eyebrow">Sortwise</p>
      <h2 id="view-title">${title}</h2>
      <div class="placeholder__surface">${text}</div>
      <button class="primary-button" type="button" data-action="${action}">${buttonLabel}</button>
    </section>
  `;
}

const STATUS_META = Object.freeze({
  locked: { icon: "🔒", label: "Locked" },
  available: { icon: "→", label: "Ready" },
  incomplete: { icon: "◌", label: "In progress" },
  solved: { icon: "✓", label: "Solved" },
  perfect: { icon: "★", label: "Perfect" },
});

function isCompleted(levelId, progress = appState.progress) {
  return ["solved", "perfect"].includes(progress[levelId]?.bestResult);
}

function getLevelStatus(level, progress = appState.progress) {
  if (level.order > 1) {
    const completedPrefix = LEVELS
      .filter((candidate) => candidate.order < level.order)
      .every((candidate) => isCompleted(candidate.id, progress));
    if (!completedPrefix) return "locked";
  }

  const result = progress[level.id];
  if (result?.bestResult === "perfect") return "perfect";
  if (result?.bestResult === "solved") return "solved";
  return result?.started ? "incomplete" : "available";
}

function renderLevelSelect() {
  const completedCount = LEVELS.findIndex((level) => !isCompleted(level.id));
  const completedPrefixCount = completedCount === -1 ? LEVELS.length : completedCount;
  const tiles = LEVELS.map((level) => {
    const status = getLevelStatus(level);
    const meta = STATUS_META[status];
    return `
      <button
        class="level-tile level-tile--${status}"
        type="button"
        data-action="open-level"
        data-level-id="${level.id}"
        data-status="${status}"
        aria-label="Level ${level.order}: ${level.title}. Difficulty ${level.difficulty} of 3. ${meta.label}."
      >
        <span class="level-tile__number" aria-hidden="true">${String(level.order).padStart(2, "0")}</span>
        <span class="level-tile__content">
          <strong>${level.title}</strong>
          <small>${level.subtitle}</small>
          <span class="level-tile__meta">
            <span>Difficulty ${level.difficulty}/3</span>
            <span class="status-badge"><span aria-hidden="true">${meta.icon}</span> ${meta.label}</span>
          </span>
        </span>
      </button>
    `;
  }).join("");

  return `
    <section class="screen-view level-select" aria-labelledby="level-select-title">
      <div class="level-select__heading">
        <div>
          <p class="eyebrow">First playtest</p>
          <h2 id="level-select-title">Choose a table</h2>
        </div>
        <p class="progress-count" aria-label="${completedPrefixCount} of ${LEVELS.length} levels complete">
          <strong>${completedPrefixCount}</strong> / ${LEVELS.length}
        </p>
      </div>
      <p class="level-notice" role="status">${appState.notice}</p>
      <div class="level-list">${tiles}</div>
      <button class="reset-button" type="button" data-action="ask-reset">Reset progress</button>
    </section>
  `;
}

function startLevel(levelId) {
  const level = LEVELS.find((candidate) => candidate.id === levelId);
  if (!level) return;

  const status = getLevelStatus(level);
  if (status === "locked") {
    const prerequisite = LEVELS.find((candidate) => candidate.order < level.order && !isCompleted(candidate.id));
    appState.notice = `Complete level ${prerequisite?.order ?? level.order - 1} to unlock this table.`;
    render();
    return;
  }

  appState.notice = "";
  appState.currentLevel = createGameState(level);
  if (!isCompleted(levelId)) {
    appState.progress[levelId] = { ...appState.progress[levelId], started: true };
  }
  if (appState.screen === SCREENS.GAME) {
    appState.animateNextRender = true;
    render();
  }
  else navigate(SCREENS.GAME);
}

function renderCard(item, containerId) {
  const state = appState.currentLevel;
  const status = state.cardStatus[item.id] ?? "idle";
  const placement = state.placements[item.id];
  const position = placement.position;
  const maskStyle = item.image?.maskSrc ? `--card-mask:url('${new URL(item.image.maskSrc, document.baseURI).href}');` : "";
  const placedClass = containerId === TRAY_ID ? "" : " game-card--placed";
  const statusText = status === "error" ? ", needs another place" : status === "correct" ? ", correct" : "";
  const statusMark = status === "error" ? "!" : status === "correct" ? "✓" : "";
  return `
    <button
      class="game-card game-card--${status}${placedClass}"
      type="button"
      data-action="cycle-card"
      data-card-id="${item.id}"
      data-card-shape="${item.shape}"
      data-card-has-mask="${Boolean(item.image?.maskSrc)}"
      style="left:${position.x}px;top:${position.y}px;z-index:${placement.z};--card-rotation:${position.rotation}deg;${maskStyle}"
      aria-label="${item.title}${statusText}, in ${containerId === TRAY_ID ? "card tray" : containerId.replaceAll("_", " ")}. Drag to move; press Enter to move to the next area."
    >${renderCardVisual(item)}<span class="game-card__title">${item.shortTitle}</span>${statusMark ? `<span class="card-state-mark" aria-hidden="true">${statusMark}</span>` : ""}</button>
  `;
}

function surfaceHeight(level, containerId) {
  if (containerId === TRAY_ID) {
    const shape = level.cards.some((card) => card.shape === "portrait")
      ? "portrait"
      : level.cards.some((card) => card.shape === "flag")
        ? "flag"
        : "rectangle";
    if (shape === "portrait" || shape === "flag") {
      const viewportHeight = typeof window === "undefined" ? 720 : window.innerHeight;
      const maximum = shape === "portrait" ? 360 : 312;
      const minimum = shape === "portrait" ? 220 : 200;
      return Math.max(minimum, Math.min(maximum, viewportHeight - 490));
    }
    const columns = 3;
    const rowHeight = 54;
    const minimum = 174;
    return Math.max(minimum, Math.ceil(level.cards.length / columns) * rowHeight + 16);
  }
  return level.categories.length >= 4 ? 136 : 120;
}

function clampRenderedCards() {
  const state = appState.currentLevel;
  if (!state) return;
  for (const card of screenElement.querySelectorAll(".game-card")) {
    const surface = card.parentElement;
    const placement = state.placements[card.dataset.cardId];
    if (!surface || !placement) continue;
    const insetX = Math.min(4, Math.max(0, (surface.clientWidth - card.offsetWidth) / 2));
    const insetY = Math.min(4, Math.max(0, (surface.clientHeight - card.offsetHeight) / 2));
    const maxX = Math.max(insetX, surface.clientWidth - card.offsetWidth - insetX);
    const maxY = Math.max(insetY, surface.clientHeight - card.offsetHeight - insetY);
    if (placement.position.initial) {
      placement.position.x = insetX + placement.position.x * (maxX - insetX);
      placement.position.y = insetY + placement.position.y * (maxY - insetY);
      delete placement.position.initial;
    }
    placement.position.x = Math.max(insetX, Math.min(placement.position.x, maxX));
    placement.position.y = Math.max(insetY, Math.min(placement.position.y, maxY));
    card.style.left = `${placement.position.x}px`;
    card.style.top = `${placement.position.y}px`;
  }
}

function renderGame() {
  const state = appState.currentLevel;
  const level = state ? LEVELS.find((candidate) => candidate.id === state.levelId) : null;
  if (!state || !level) return placeholderView("No active level", "Return to the level list to choose a table.", "Back to levels", "show-levels");
  if (state.phase === "completed") {
    const nextLevel = LEVELS.find((candidate) => candidate.order === level.order + 1);
    const facts = level.cards.slice(0, 4).map((item) => `
      <li><strong>${item.title}</strong><span>${item.explanation}</span></li>
    `).join("");
    return `
      <section class="screen-view completed-view" aria-labelledby="completed-title">
        <div class="completed-view__mark" aria-hidden="true">✓</div>
        <p class="eyebrow">Level ${level.order} complete</p>
        <h2 id="completed-title">${state.result === "perfect" ? "Perfect" : "Solved"}</h2>
        <p class="lead">${level.completionText}</p>
        <ul class="fact-list" aria-label="What these cards teach">${facts}</ul>
        ${nextLevel
          ? `<div class="result-actions">
              <button class="primary-button" type="button" data-action="next-level">Next level</button>
              <button class="secondary-button" type="button" data-action="show-levels">Level list</button>
            </div>`
          : `<p class="playtest-complete">You completed the first playtest set.</p>
             <button class="primary-button" type="button" data-action="show-levels">Finish playtest</button>`}
      </section>
    `;
  }

  const cardsById = new Map(level.cards.map((item) => [item.id, item]));
  const zones = level.categories.map((category) => {
    const cardIds = getCardsInContainer(state, category.id);
    return `
      <section class="game-zone" data-container-id="${category.id}" aria-labelledby="zone-${category.id}">
        <header class="game-zone__header">
          <h3 id="zone-${category.id}">${category.title}</h3>
          <span>${cardIds.length}</span>
        </header>
        <div class="game-zone__cards" style="--card-surface-height:${surfaceHeight(level, category.id)}px">
          ${cardIds.map((cardId) => renderCard(cardsById.get(cardId), category.id)).join("")}
        </div>
      </section>
    `;
  }).join("");
  const trayCards = getCardsInContainer(state, TRAY_ID);
  const checkReady = canCheck(state);
  const errorCount = state.lastCheck.errorCardIds.length;
  const usesVisualDeck = level.cards.some((card) => card.shape === "portrait" || card.shape === "flag");
  const checkHint = state.phase === "checked_with_errors"
    ? `Almost — ${errorCount} ${errorCount === 1 ? "card needs" : "cards need"} another place`
    : checkReady ? "All cards placed" : "Place all cards";

  return `
    <section class="screen-view game-view${usesVisualDeck ? " game-view--visual-deck" : ""}" aria-labelledby="game-title">
      <div class="game-heading">
        <p class="eyebrow">Level ${level.order} · Difficulty ${level.difficulty}/3</p>
        <h2 id="game-title">${level.title}</h2>
        <p>${level.subtitle}</p>
      </div>
      <div class="game-zones" data-zone-count="${level.categories.length}">${zones}</div>
      <section class="card-tray" data-container-id="${TRAY_ID}" aria-labelledby="tray-title" style="--card-surface-height:${surfaceHeight(level, TRAY_ID)}px">
        <header class="card-tray__header">
          <h3 id="tray-title">Cards</h3>
          <span>${trayCards.length} left</span>
        </header>
        <div class="card-tray__cards">
          ${trayCards.map((cardId) => renderCard(cardsById.get(cardId), TRAY_ID)).join("")}
        </div>
      </section>
      <footer class="check-bar">
        <p id="check-hint" role="status">${checkHint}</p>
        <button class="primary-button check-button" type="button" data-action="check" ${checkReady ? "" : "disabled"} aria-describedby="check-hint">${state.checks ? "Check again" : "Check"}</button>
      </footer>
    </section>
  `;
}

function cycleCard(cardId) {
  const state = appState.currentLevel;
  const level = LEVELS.find((candidate) => candidate.id === state?.levelId);
  if (!state || !level || state.phase === "completed") return;
  const containers = [TRAY_ID, ...level.categories.map((category) => category.id)];
  const current = state.placements[cardId]?.containerId;
  const next = containers[(containers.indexOf(current) + 1) % containers.length];
  const card = screenElement.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`);
  const sourceSurface = card?.parentElement;
  const targetSurface = screenElement
    .querySelector(`[data-container-id="${CSS.escape(next)}"]`)
    ?.querySelector(".game-zone__cards, .card-tray__cards");
  const position = state.placements[cardId].position;
  const sourceSpaceX = Math.max(0, (sourceSurface?.clientWidth ?? 0) - (card?.offsetWidth ?? 0));
  const sourceSpaceY = Math.max(0, (sourceSurface?.clientHeight ?? 0) - (card?.offsetHeight ?? 0));
  const targetSpaceX = Math.max(0, (targetSurface?.clientWidth ?? 0) - (card?.offsetWidth ?? 0));
  const targetSpaceY = Math.max(0, (targetSurface?.clientHeight ?? 0) - (card?.offsetHeight ?? 0));
  const sourceInsetX = Math.min(4, sourceSpaceX / 2);
  const sourceInsetY = Math.min(4, sourceSpaceY / 2);
  const targetInsetX = Math.min(4, targetSpaceX / 2);
  const targetInsetY = Math.min(4, targetSpaceY / 2);
  const sourceRangeX = Math.max(0, sourceSpaceX - sourceInsetX * 2);
  const sourceRangeY = Math.max(0, sourceSpaceY - sourceInsetY * 2);
  const targetRangeX = Math.max(0, targetSpaceX - targetInsetX * 2);
  const targetRangeY = Math.max(0, targetSpaceY - targetInsetY * 2);
  const translatedPosition = {
    x: sourceRangeX ? targetInsetX + ((position.x - sourceInsetX) / sourceRangeX) * targetRangeX : position.x,
    y: sourceRangeY ? targetInsetY + ((position.y - sourceInsetY) / sourceRangeY) * targetRangeY : position.y,
    rotation: position.rotation,
  };
  moveCard(state, level, cardId, next, translatedPosition);
  render();
}

function performCheck() {
  const state = appState.currentLevel;
  const level = LEVELS.find((candidate) => candidate.id === state?.levelId);
  if (!state || !level || !canCheck(state)) return;
  const result = checkAnswers(state, level);
  if (result.status === "perfect" || result.status === "solved") {
    progressDocument = recordCompletion(progressDocument, level.id, result.status, state.checks);
    appState.progress = projectCompletedLevels(progressDocument);
    appState.storageWarning = getStorageWarning();
  }
  render();
}

function startNextLevel() {
  const current = LEVELS.find((candidate) => candidate.id === appState.currentLevel?.levelId);
  const next = LEVELS.find((candidate) => candidate.order === current?.order + 1);
  if (next) startLevel(next.id);
}

function renderResetDialog() {
  const modalLayer = document.querySelector("#modal-layer");
  document.querySelector(".topbar").inert = true;
  screenElement.inert = true;
  modalLayer.innerHTML = `
    <div class="modal-backdrop">
      <section class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-description">
        <p class="eyebrow">Fresh start</p>
        <h2 id="reset-title">Reset all progress?</h2>
        <p id="reset-description" class="lead">Completed levels and best results will be cleared.</p>
        <div class="dialog-actions">
          <button class="secondary-button" type="button" data-action="cancel-reset">Keep progress</button>
          <button class="danger-button" type="button" data-action="confirm-reset">Reset</button>
        </div>
      </section>
    </div>
  `;
  modalLayer.querySelector("[data-action='cancel-reset']").focus();
}

function closeResetDialog({ restoreFocus = true } = {}) {
  document.querySelector("#modal-layer").innerHTML = "";
  document.querySelector(".topbar").inert = false;
  screenElement.inert = false;
  if (restoreFocus) document.querySelector("[data-action='ask-reset']")?.focus();
}

function resetProgress() {
  progressDocument = clearProgress();
  appState.progress = projectCompletedLevels(progressDocument);
  appState.currentLevel = null;
  appState.notice = "Progress reset. Level one is ready.";
  appState.storageWarning = getStorageWarning();
  closeResetDialog({ restoreFocus: false });
  render();
}

function navigate(screen, { replace = false } = {}) {
  if (!views[screen] || screen === appState.screen) return;

  if (appState.screen === SCREENS.GAME && screen !== SCREENS.GAME) cancelActiveDrag();

  appState.screen = screen;
  appState.animateNextRender = true;
  appState.trail = replace
    ? [...appState.trail.slice(0, -1), screen]
    : [...appState.trail, screen];
  const historyMethod = replace ? "replaceState" : "pushState";
  window.history[historyMethod]({ screen, trail: appState.trail }, "");
  render();
}

function returnTo(screen) {
  const targetIndex = appState.trail.lastIndexOf(screen);
  const currentIndex = appState.trail.length - 1;

  if (targetIndex >= 0 && targetIndex < currentIndex) {
    window.history.go(targetIndex - currentIndex);
    return;
  }

  navigate(screen, { replace: true });
}

function goBack() {
  if (appState.screen !== SCREENS.START) window.history.back();
}

function render() {
  const appShell = document.querySelector(".app-shell");
  appShell.classList.toggle("is-screen-transitioning", appState.animateNextRender);
  screenElement.innerHTML = views[appState.screen]();
  if (appState.storageWarning) {
    screenElement.insertAdjacentHTML("afterbegin", `<p class="storage-warning" role="status">${appState.storageWarning}</p>`);
  }
  backButton.hidden = appState.screen === SCREENS.START;
  const topbarTitle = document.querySelector(".brand");
  const topbarProgress = document.querySelector("#topbar-progress");
  if (appState.screen === SCREENS.GAME && appState.currentLevel) {
    const level = LEVELS.find((candidate) => candidate.id === appState.currentLevel.levelId);
    topbarTitle.textContent = "Sortwise";
    topbarProgress.textContent = `${countPlacedCards(appState.currentLevel)} / ${level.cards.length}`;
  } else {
    topbarTitle.textContent = "Sortwise";
    topbarProgress.textContent = "";
  }
  screenElement.focus({ preventScroll: true });
  clampRenderedCards();
  if (appState.animateNextRender) {
    screenElement.querySelector(".screen-view")?.addEventListener("animationend", () => {
      appShell.classList.remove("is-screen-transitioning");
    }, { once: true });
  }
  appState.animateNextRender = false;
}

document.addEventListener("click", (event) => {
  const actionTarget = event.target.closest("[data-action]");
  if (!actionTarget) return;
  if (actionTarget.dataset.action === "cycle-card" && event.detail !== 0) return;

  event.preventDefault();
  const actions = {
    home: () => returnTo(SCREENS.START),
    start: () => navigate(SCREENS.LEVEL_SELECT),
    "show-levels": () => returnTo(SCREENS.LEVEL_SELECT),
    "open-level": () => startLevel(actionTarget.dataset.levelId),
    "cycle-card": () => cycleCard(actionTarget.dataset.cardId),
    check: performCheck,
    "next-level": startNextLevel,
    "ask-reset": renderResetDialog,
    "cancel-reset": closeResetDialog,
    "confirm-reset": resetProgress,
  };

  actions[actionTarget.dataset.action]?.();
});

backButton.addEventListener("click", goBack);

document.addEventListener("keydown", (event) => {
  const dialog = document.querySelector("[role='dialog']");
  if (!dialog) return;
  if (event.key === "Escape") {
    closeResetDialog();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = [...dialog.querySelectorAll("button:not([disabled])")];
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

window.addEventListener("popstate", (event) => {
  cancelActiveDrag();
  appState.screen = views[event.state?.screen] ? event.state.screen : SCREENS.START;
  appState.animateNextRender = true;
  appState.trail = Array.isArray(event.state?.trail)
    ? event.state.trail
    : [appState.screen];
  render();
});

window.history.replaceState({ screen: appState.screen, trail: appState.trail }, "");
initializeDragAndDrop({
  root: screenElement,
  getState: () => appState.screen === SCREENS.GAME ? appState.currentLevel : null,
  getLevel: () => LEVELS.find((level) => level.id === appState.currentLevel?.levelId) ?? null,
  onDrop: (cardId, containerId, position) => {
    const level = LEVELS.find((candidate) => candidate.id === appState.currentLevel?.levelId);
    if (level && moveCard(appState.currentLevel, level, cardId, containerId, position)) render();
  },
});
window.addEventListener("resize", clampRenderedCards);
render();

export { SCREENS, appState, getLevelStatus, navigate, render, renderCard };
