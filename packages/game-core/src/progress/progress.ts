import type { ContentManifest } from "@sortoria/game-contracts";
import type { Completion, ProgressResult, ProgressState } from "./types.js";

function compareIdentifier(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function orderedPacks(manifest: ContentManifest): ContentManifest["packs"] {
  return [...manifest.packs].sort(
    (left, right) => left.order - right.order || compareIdentifier(left.id, right.id),
  );
}

function unlockedPacks(manifest: ContentManifest, completedLevels: ReadonlySet<string>): string[] {
  const packs = orderedPacks(manifest);
  const unlocked: string[] = [];
  for (let index = 0; index < packs.length; index += 1) {
    const pack = packs[index];
    if (!pack) continue;
    if (index === 0) {
      unlocked.push(pack.id);
      continue;
    }
    const previous = packs[index - 1];
    if (!previous?.levelIds.every((levelId) => completedLevels.has(levelId))) break;
    unlocked.push(pack.id);
  }
  return unlocked;
}

export function createProgress(manifest: ContentManifest): ProgressState {
  return {
    schemaVersion: 1,
    bestResults: {},
    unlockedPackIds: unlockedPacks(manifest, new Set()),
  };
}

export function recordCompletion(
  state: ProgressState,
  manifest: ContentManifest,
  completion: Completion,
): ProgressResult {
  const pack = manifest.packs.find(({ levelIds }) => levelIds.includes(completion.levelId));
  if (!pack)
    return {
      ok: false,
      state,
      error: { code: "invalid_level", subject: completion.levelId },
    };
  if (!state.unlockedPackIds.includes(pack.id))
    return { ok: false, state, error: { code: "locked_level", subject: completion.levelId } };
  if (!Number.isSafeInteger(completion.checks) || completion.checks < 1)
    return { ok: false, state, error: { code: "invalid_result", subject: completion.levelId } };

  const previous = Object.hasOwn(state.bestResults, completion.levelId)
    ? state.bestResults[completion.levelId]
    : undefined;
  const improved = !previous || completion.checks < previous.checks;
  const bestResults = improved
    ? { ...state.bestResults, [completion.levelId]: { checks: completion.checks } }
    : state.bestResults;
  const unlockedPackIds = unlockedPacks(manifest, new Set(Object.keys(bestResults)));
  const newlyUnlocked = unlockedPackIds.filter((packId) => !state.unlockedPackIds.includes(packId));
  const nextState: ProgressState =
    bestResults === state.bestResults && newlyUnlocked.length === 0
      ? state
      : { ...state, bestResults, unlockedPackIds };
  return {
    ok: true,
    state: nextState,
    events: [
      { type: "completion_recorded", levelId: completion.levelId, improved },
      ...newlyUnlocked.map((packId) => ({ type: "pack_unlocked" as const, packId })),
    ],
  };
}
