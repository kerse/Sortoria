import { getShuffledCards } from "./levels.js";

const TRAY_ID = "tray";
const CARD_STATES = new Set(["idle", "dragging", "correct", "error"]);

function cardHash(cardId) {
  return [...cardId].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 7);
}

function seededUnit(seed) {
  let value = seed >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return ((value ^ (value >>> 15)) >>> 0) / 0x1_0000_0000;
}

export function createFreePosition(cardId, slot = 0, shape = "rectangle", layoutSeed = 0) {
  const hash = cardHash(cardId) ^ Math.imul(layoutSeed >>> 0, 0x9e3779b1);
  const rotationRange = shape === "portrait" ? 2.5 : shape === "flag" ? 1.4 : 3;
  return {
    // x and y are ratios until the first render measures the real card surface.
    x: seededUnit(hash ^ 0x68bc21eb),
    y: seededUnit(hash ^ 0x02e5be93),
    rotation: (seededUnit(hash ^ 0x1b56c4e9) * 2 - 1) * rotationRange,
    initial: true,
  };
}

function sanitizePosition(position, fallback) {
  const source = position && typeof position === "object" ? position : fallback;
  return {
    x: Number.isFinite(source.x) ? Math.max(0, source.x) : fallback.x,
    y: Number.isFinite(source.y) ? Math.max(0, source.y) : fallback.y,
    rotation: Number.isFinite(source.rotation) ? Math.max(-4, Math.min(4, source.rotation)) : fallback.rotation,
    ...(source.initial === true ? { initial: true } : {}),
  };
}

export function createGameState(level, random = Math.random) {
  if (!level) throw new Error("A level is required to create game state");
  const cards = getShuffledCards(level, random);
  const layoutSeed = Math.floor(random() * 0x1_0000_0000);
  const placements = {};
  const cardStatus = {};

  cards.forEach((item, index) => {
    placements[item.id] = {
      containerId: TRAY_ID,
      index,
      position: createFreePosition(item.id, index, item.shape, layoutSeed),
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

export function moveCard(state, level, cardId, targetContainerId, targetPosition) {
  if (state.phase === "completed") return false;
  const placement = state.placements[cardId];
  if (!placement) throw new Error(`Unknown card: ${cardId}`);

  const validContainers = new Set([TRAY_ID, ...level.categories.map((category) => category.id)]);
  if (!validContainers.has(targetContainerId)) throw new Error(`Unknown container: ${targetContainerId}`);

  const targetCards = getCardsInContainer(state, targetContainerId).filter((id) => id !== cardId);
  const nextIndex = placement.containerId === targetContainerId
    ? placement.index
    : targetCards.reduce((highest, id) => Math.max(highest, state.placements[id].index), -1) + 1;

  placement.containerId = targetContainerId;
  placement.index = nextIndex;
  const card = level.cards.find((item) => item.id === cardId);
  placement.position = sanitizePosition(targetPosition, createFreePosition(cardId, targetCards.length, card?.shape));
  placement.z = state.nextZ++;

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
