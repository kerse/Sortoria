import { getShuffledCards } from "./levels.js";

const TRAY_ID = "tray";
const CARD_STATES = new Set(["idle", "dragging", "correct", "error"]);

function cardHash(cardId) {
  return [...cardId].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 7);
}

export function createFreePosition(cardId, slot = 0) {
  const hash = cardHash(cardId);
  return {
    x: 8 + (slot % 2) * 132 + ((hash % 7) - 3),
    y: 8 + Math.floor(slot / 2) * 58 + (hash % 11),
    rotation: ((hash % 9) - 4) * 0.45,
  };
}

function sanitizePosition(position, fallback) {
  const source = position && typeof position === "object" ? position : fallback;
  return {
    x: Number.isFinite(source.x) ? Math.max(0, source.x) : fallback.x,
    y: Number.isFinite(source.y) ? Math.max(0, source.y) : fallback.y,
    rotation: Number.isFinite(source.rotation) ? Math.max(-4, Math.min(4, source.rotation)) : fallback.rotation,
  };
}

export function createGameState(level, random = Math.random) {
  if (!level) throw new Error("A level is required to create game state");
  const cards = getShuffledCards(level, random);
  const placements = {};
  const cardStatus = {};

  cards.forEach((item, index) => {
    placements[item.id] = {
      containerId: TRAY_ID,
      index,
      position: createFreePosition(item.id, index),
      z: index + 1,
    };
    cardStatus[item.id] = "idle";
  });

  return {
    levelId: level.id,
    phase: "playing",
    checks: 0,
    placements,
    cardStatus,
    activeDrag: null,
    nextZ: cards.length + 1,
    lastCheck: { errorCardIds: [], correctCardIds: [] },
    result: null,
  };
}

export function getCardsInContainer(state, containerId) {
  return Object.entries(state.placements)
    .filter(([, placement]) => placement.containerId === containerId)
    .sort(([, left], [, right]) => left.index - right.index)
    .map(([cardId]) => cardId);
}

export function countPlacedCards(state) {
  return Object.values(state.placements).filter((placement) => placement.containerId !== TRAY_ID).length;
}

export function canCheck(state) {
  return state.phase !== "completed" && getCardsInContainer(state, TRAY_ID).length === 0;
}

function normalizeContainerIndices(state, containerId) {
  getCardsInContainer(state, containerId).forEach((cardId, index) => {
    state.placements[cardId].index = index;
  });
}

export function moveCard(state, level, cardId, targetContainerId, targetIndex = Number.POSITIVE_INFINITY, targetPosition) {
  if (state.phase === "completed") return false;
  const placement = state.placements[cardId];
  if (!placement) throw new Error(`Unknown card: ${cardId}`);

  const validContainers = new Set([TRAY_ID, ...level.categories.map((category) => category.id)]);
  if (!validContainers.has(targetContainerId)) throw new Error(`Unknown container: ${targetContainerId}`);

  const sourceContainerId = placement.containerId;
  const targetCards = getCardsInContainer(state, targetContainerId).filter((id) => id !== cardId);
  const safeIndex = Number.isFinite(targetIndex)
    ? Math.max(0, Math.min(Math.trunc(targetIndex), targetCards.length))
    : targetCards.length;

  placement.containerId = targetContainerId;
  placement.index = safeIndex;
  placement.position = sanitizePosition(targetPosition, createFreePosition(cardId, safeIndex));
  placement.z = state.nextZ++;
  targetCards.splice(safeIndex, 0, cardId);
  targetCards.forEach((id, index) => {
    state.placements[id].index = index;
  });
  if (sourceContainerId !== targetContainerId) normalizeContainerIndices(state, sourceContainerId);

  if (!CARD_STATES.has(state.cardStatus[cardId])) state.cardStatus[cardId] = "idle";
  state.cardStatus[cardId] = "idle";
  if (state.phase === "checked_with_errors") {
    state.lastCheck.errorCardIds = state.lastCheck.errorCardIds.filter((id) => id !== cardId);
    state.lastCheck.correctCardIds = state.lastCheck.correctCardIds.filter((id) => id !== cardId);
    if (state.lastCheck.errorCardIds.length === 0) state.phase = "playing";
  }
  return true;
}

export function checkAnswers(state, level) {
  if (!canCheck(state)) {
    return { status: "incomplete", errorCardIds: [], correctCardIds: [] };
  }

  state.checks += 1;
  const errorCardIds = [];
  const correctCardIds = [];
  for (const item of level.cards) {
    if (state.placements[item.id].containerId === item.correctCategoryId) {
      correctCardIds.push(item.id);
      state.cardStatus[item.id] = "correct";
    } else {
      errorCardIds.push(item.id);
      state.cardStatus[item.id] = "error";
    }
  }
  state.lastCheck = { errorCardIds, correctCardIds };

  if (errorCardIds.length) {
    state.phase = "checked_with_errors";
    state.result = null;
    return { status: "incomplete", errorCardIds, correctCardIds };
  }

  state.phase = "completed";
  state.result = state.checks === 1 ? "perfect" : "solved";
  return { status: state.result, errorCardIds, correctCardIds };
}

export { TRAY_ID };
