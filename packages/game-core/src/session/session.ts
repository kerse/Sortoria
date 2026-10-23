import { MAX_CARDS_PER_LEVEL } from "@sortoria/game-contracts";
import type { LevelDefinition, Placement } from "@sortoria/game-contracts";
import { canonicalSeed, createRandom, randomInteger } from "./random.js";
import type {
  CardSessionState,
  CommandError,
  CommandResult,
  LayoutProfile,
  MoveCardCommand,
  SessionCommand,
  SessionState,
} from "./types.js";

const LOGICAL_MIN = 0;
const LOGICAL_MAX = 10_000;
const MINIMUM_Z_COMPACTION_THRESHOLD = 64;

export const DEFAULT_LAYOUT_PROFILE: LayoutProfile = {
  initialContainerId: "table",
  maxRotation: 8,
};

function validProfile(profile: LayoutProfile): boolean {
  return (
    profile.initialContainerId.length > 0 &&
    Number.isSafeInteger(profile.maxRotation) &&
    profile.maxRotation >= 0 &&
    profile.maxRotation <= 180
  );
}

function assertLevel(level: LevelDefinition, profile: LayoutProfile): void {
  if (!validProfile(profile)) throw new RangeError("invalid logical layout profile");
  if (level.cards.length < 1 || level.cards.length > MAX_CARDS_PER_LEVEL)
    throw new RangeError(`level must contain 1–${MAX_CARDS_PER_LEVEL} cards`);
  if (new Set(level.cards.map(({ id }) => id)).size !== level.cards.length)
    throw new RangeError("level card IDs must be unique");
  if (new Set(level.categories.map(({ id }) => id)).size !== level.categories.length)
    throw new RangeError("level category IDs must be unique");
  if (level.categories.some(({ id }) => id === profile.initialContainerId))
    throw new RangeError("initial container ID must not collide with a category ID");
}

function commandError(state: SessionState, error: CommandError): CommandResult {
  return { ok: false, state, error };
}

function isLogicalCoordinate(value: number): boolean {
  return Number.isInteger(value) && value >= LOGICAL_MIN && value <= LOGICAL_MAX;
}

function knownContainers(level: LevelDefinition, profile: LayoutProfile): Set<string> {
  return new Set([profile.initialContainerId, ...level.categories.map(({ id }) => id)]);
}

export function createSession(
  level: LevelDefinition,
  seed: number,
  profile: LayoutProfile = DEFAULT_LAYOUT_PROFILE,
): SessionState {
  assertLevel(level, profile);
  const normalizedSeed = canonicalSeed(seed);
  const random = createRandom(normalizedSeed);
  const cards = Object.fromEntries(
    level.cards.map(({ id }, index) => [
      id,
      {
        placement: {
          containerId: profile.initialContainerId,
          x: randomInteger(random, LOGICAL_MIN, LOGICAL_MAX),
          y: randomInteger(random, LOGICAL_MIN, LOGICAL_MAX),
          z: index,
        },
        rotation: randomInteger(random, -profile.maxRotation, profile.maxRotation),
      } satisfies CardSessionState,
    ]),
  );
  return {
    schemaVersion: 1,
    levelId: level.id,
    seed: normalizedSeed,
    phase: "sorting",
    layoutProfile: { ...profile },
    cards,
    checks: 0,
    feedback: {},
  };
}

function compareCardOrder(
  [leftId, left]: readonly [string, CardSessionState],
  [rightId, right]: readonly [string, CardSessionState],
): number {
  if (left.placement.z !== right.placement.z) return left.placement.z < right.placement.z ? -1 : 1;
  if (leftId === rightId) return 0;
  return leftId < rightId ? -1 : 1;
}

export function normalizeZOrder(
  cards: Readonly<Record<string, CardSessionState>>,
): Readonly<Record<string, CardSessionState>> {
  const result: Record<string, CardSessionState> = { ...cards };
  const containers = new Map<string, [string, CardSessionState][]>();
  for (const entry of Object.entries(cards)) {
    const entries = containers.get(entry[1].placement.containerId) ?? [];
    entries.push(entry);
    containers.set(entry[1].placement.containerId, entries);
  }
  for (const entries of containers.values()) {
    entries.sort(compareCardOrder).forEach(([cardId, card], z) => {
      if (card.placement.z === z) return;
      result[cardId] = { ...card, placement: { ...card.placement, z } };
    });
  }
  return result;
}

function normalizeDestinationForLift(
  cards: Readonly<Record<string, CardSessionState>>,
  containerId: string,
  excludedCardId: string,
): Readonly<Record<string, CardSessionState>> {
  const result: Record<string, CardSessionState> = { ...cards };
  Object.entries(cards)
    .filter(
      ([cardId, card]) => cardId !== excludedCardId && card.placement.containerId === containerId,
    )
    .sort(compareCardOrder)
    .forEach(([cardId, card], z) => {
      if (card.placement.z === z) return;
      result[cardId] = { ...card, placement: { ...card.placement, z } };
    });
  return result;
}

function maximumZ(
  cards: Readonly<Record<string, CardSessionState>>,
  containerId: string,
  excludedCardId: string,
): number {
  let maximum = -1;
  for (const [cardId, card] of Object.entries(cards)) {
    if (cardId !== excludedCardId && card.placement.containerId === containerId)
      maximum = Math.max(maximum, card.placement.z);
  }
  return maximum;
}

function zCompactionThreshold(
  cards: Readonly<Record<string, CardSessionState>>,
  containerId: string,
): number {
  const siblings = Object.values(cards).filter(
    ({ placement }) => placement.containerId === containerId,
  ).length;
  return Math.max(MINIMUM_Z_COMPACTION_THRESHOLD, siblings * 4);
}

function moveCard(
  state: SessionState,
  level: LevelDefinition,
  command: MoveCardCommand,
  profile: LayoutProfile,
): CommandResult {
  if (state.phase === "completed") return commandError(state, { code: "invalid_phase" });
  const current = state.cards[command.cardId];
  if (!current || !level.cards.some(({ id }) => id === command.cardId))
    return commandError(state, { code: "invalid_card", subject: command.cardId });
  const { destination } = command;
  if (!knownContainers(level, profile).has(destination.containerId))
    return commandError(state, { code: "invalid_container", subject: destination.containerId });
  if (!isLogicalCoordinate(destination.x) || !isLogicalCoordinate(destination.y))
    return commandError(state, { code: "invalid_coordinate", subject: command.cardId });
  if (
    !Number.isFinite(destination.rotation) ||
    Math.abs(destination.rotation) > profile.maxRotation
  )
    return commandError(state, { code: "invalid_rotation", subject: command.cardId });

  let cards = state.cards;
  let top = maximumZ(cards, destination.containerId, command.cardId);
  if (
    top >= zCompactionThreshold(cards, destination.containerId) ||
    top >= Number.MAX_SAFE_INTEGER - level.cards.length - 1
  ) {
    cards = normalizeDestinationForLift(cards, destination.containerId, command.cardId);
    top = maximumZ(cards, destination.containerId, command.cardId);
  }
  const placement: Placement = {
    containerId: destination.containerId,
    x: destination.x,
    y: destination.y,
    z: top + 1,
  };
  const feedback = { ...state.feedback };
  delete feedback[command.cardId];
  return {
    ok: true,
    state: {
      ...state,
      cards: { ...cards, [command.cardId]: { placement, rotation: destination.rotation } },
      feedback,
      phase:
        state.phase === "errors_visible" && Object.keys(feedback).length === 0
          ? "sorting"
          : state.phase,
    },
    events: [{ type: "card_moved", cardId: command.cardId, containerId: destination.containerId }],
  };
}

function checkSession(state: SessionState, level: LevelDefinition): CommandResult {
  if (state.phase === "completed") return commandError(state, { code: "invalid_phase" });
  const categories = new Set(level.categories.map(({ id }) => id));
  const incompleteCard = level.cards.find(({ id }) => {
    const card = state.cards[id];
    return !card || !categories.has(card.placement.containerId);
  });
  if (incompleteCard)
    return commandError(state, { code: "incomplete", subject: incompleteCard.id });

  const incorrectCardIds = level.cards
    .filter(
      ({ id, correctCategoryId }) => state.cards[id]?.placement.containerId !== correctCategoryId,
    )
    .map(({ id }) => id);
  const checkNumber = state.checks + 1;
  const correct = incorrectCardIds.length === 0;
  return {
    ok: true,
    state: {
      ...state,
      phase: correct ? "completed" : "errors_visible",
      checks: checkNumber,
      feedback: Object.fromEntries(incorrectCardIds.map((id) => [id, "incorrect" as const])),
    },
    events: [{ type: "check_completed", checkNumber, correct, incorrectCardIds }],
  };
}

export function dispatchSession(
  state: SessionState,
  level: LevelDefinition,
  command: SessionCommand,
): CommandResult {
  if (state.levelId !== level.id)
    return commandError(state, { code: "level_mismatch", subject: level.id });
  const profile = state.layoutProfile;
  if (!validProfile(profile))
    return commandError(state, { code: "invalid_container", subject: profile.initialContainerId });
  if (command.type === "move_card") return moveCard(state, level, command, profile);
  if (command.type === "check_session") return checkSession(state, level);
  if (command.type === "restart_session") {
    const seed = command.seed ?? state.seed;
    try {
      const restarted = createSession(level, seed, profile);
      return {
        ok: true,
        state: restarted,
        events: [{ type: "session_restarted", seed: restarted.seed }],
      };
    } catch (error) {
      if (error instanceof RangeError && error.message.startsWith("seed"))
        return commandError(state, { code: "invalid_seed" });
      throw error;
    }
  }
  return commandError(state, { code: "invalid_command" });
}
