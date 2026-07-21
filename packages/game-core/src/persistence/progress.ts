import type { ContentManifest } from "@sortoria/game-contracts";
import { createProgress, recordCompletion } from "../progress/progress.js";
import type { ProgressState } from "../progress/types.js";
import { hasExactKeys, isRecord, schemaVersion } from "./guards.js";
import {
  PROGRESS_SCHEMA_VERSION,
  type ContentIdPolicy,
  type ProgressDecodeResult,
  type ProgressDocument,
} from "./types.js";

const ID_PATTERN = /^[a-z][a-z0-9_]*$/u;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/u;
const EMPTY_POLICY: ContentIdPolicy = {
  levelAliases: {},
  removedLevelIds: [],
  replayAfterContentVersion: {},
};

function compareVersions(left: string, right: string): number {
  if (!VERSION_PATTERN.test(left) || !VERSION_PATTERN.test(right)) return -1;
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

function readBestResults(value: unknown): Record<string, { checks: number }> | undefined {
  if (!isRecord(value)) return undefined;
  const result = Object.create(null) as Record<string, { checks: number }>;
  for (const [levelId, best] of Object.entries(value)) {
    if (
      !ID_PATTERN.test(levelId) ||
      !isRecord(best) ||
      !hasExactKeys(best, ["checks"]) ||
      !Number.isSafeInteger(best.checks) ||
      (best.checks as number) < 1
    )
      return undefined;
    result[levelId] = { checks: best.checks as number };
  }
  return result;
}

function migrateV1(value: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!hasExactKeys(value, ["schemaVersion", "bestChecks"]) || !isRecord(value.bestChecks))
    return undefined;
  const bestResults = Object.create(null) as Record<string, { checks: number }>;
  for (const [levelId, checks] of Object.entries(value.bestChecks)) {
    if (!ID_PATTERN.test(levelId) || !Number.isSafeInteger(checks) || (checks as number) < 1)
      return undefined;
    bestResults[levelId] = { checks: checks as number };
  }
  return { schemaVersion: 2, bestResults };
}

function migrateV2(
  value: Record<string, unknown>,
  contentVersion: string,
): Record<string, unknown> | undefined {
  if (!hasExactKeys(value, ["schemaVersion", "bestResults"])) return undefined;
  const bestResults = readBestResults(value.bestResults);
  if (!bestResults) return undefined;
  return { schemaVersion: 3, contentVersion, bestResults };
}

function invalidProgress(manifest: ContentManifest): ProgressDecodeResult {
  return {
    ok: false,
    reason: "invalid",
    fallback: createProgress(manifest),
    originalDisposition: "quarantine",
  };
}

function futureProgress(manifest: ContentManifest): ProgressDecodeResult {
  return {
    ok: false,
    reason: "future_version",
    fallback: createProgress(manifest),
    originalDisposition: "preserve",
  };
}

function resolvePolicyLevelId(
  storedId: string,
  aliases: Readonly<Record<string, string>>,
): string | undefined {
  let levelId = storedId;
  const visited = new Set<string>();
  while (Object.hasOwn(aliases, levelId)) {
    if (visited.has(levelId)) return undefined;
    visited.add(levelId);
    const target = aliases[levelId];
    if (!target) return undefined;
    levelId = target;
  }
  return levelId;
}

function normalizedResults(
  bestResults: Record<string, { checks: number }>,
  manifest: ContentManifest,
  policy: ContentIdPolicy,
  storedContentVersion: string,
): Readonly<{ bestResults: Record<string, { checks: number }>; changed: boolean }> | undefined {
  const knownLevels = new Set(manifest.packs.flatMap(({ levelIds }) => levelIds));
  const removed = new Set(policy.removedLevelIds);
  const result = Object.create(null) as Record<string, { checks: number }>;
  let changed = false;
  for (const [storedId, best] of Object.entries(bestResults)) {
    const levelId = resolvePolicyLevelId(storedId, policy.levelAliases);
    if (!levelId) return undefined;
    if (removed.has(levelId)) {
      changed = true;
      continue;
    }
    if (!knownLevels.has(levelId)) return undefined;
    const replayAfter = Object.hasOwn(policy.replayAfterContentVersion, levelId)
      ? policy.replayAfterContentVersion[levelId]
      : undefined;
    if (replayAfter && compareVersions(storedContentVersion, replayAfter) < 0) {
      changed = true;
      continue;
    }
    if (levelId !== storedId) changed = true;
    const previous = Object.hasOwn(result, levelId) ? result[levelId] : undefined;
    if (!previous || best.checks < previous.checks) result[levelId] = best;
    if (previous) changed = true;
  }
  return { bestResults: result, changed };
}

function restoreProgress(
  bestResults: Record<string, { checks: number }>,
  manifest: ContentManifest,
): ProgressState | undefined {
  let state = createProgress(manifest);
  const packs = [...manifest.packs].sort((left, right) => left.order - right.order);
  for (const pack of packs) {
    for (const levelId of pack.levelIds) {
      const best = Object.hasOwn(bestResults, levelId) ? bestResults[levelId] : undefined;
      if (!best) continue;
      const result = recordCompletion(state, manifest, { levelId, checks: best.checks });
      if (!result.ok) return undefined;
      state = result.state;
    }
  }
  return state;
}

export function encodeProgress(
  progress: ProgressState,
  manifest: ContentManifest,
): ProgressDocument {
  return {
    schemaVersion: 3,
    contentVersion: manifest.contentVersion,
    bestResults: progress.bestResults,
  };
}

export function decodeProgress(
  document: unknown,
  manifest: ContentManifest,
  policy: ContentIdPolicy = EMPTY_POLICY,
): ProgressDecodeResult {
  const version = schemaVersion(document);
  if (version !== undefined && version > PROGRESS_SCHEMA_VERSION) return futureProgress(manifest);
  if (!isRecord(document) || version === undefined) return invalidProgress(manifest);

  let value = document;
  let migrated = false;
  let storedContentVersion = "0.0.0";
  if (version === 1) {
    const next = migrateV1(value);
    if (!next) return invalidProgress(manifest);
    value = next;
    migrated = true;
  }
  if (value.schemaVersion === 2) {
    const next = migrateV2(value, manifest.contentVersion);
    if (!next) return invalidProgress(manifest);
    value = next;
    migrated = true;
  }
  if (
    !hasExactKeys(value, ["schemaVersion", "contentVersion", "bestResults"]) ||
    value.schemaVersion !== PROGRESS_SCHEMA_VERSION ||
    typeof value.contentVersion !== "string"
  )
    return invalidProgress(manifest);
  if (version === PROGRESS_SCHEMA_VERSION) {
    storedContentVersion = value.contentVersion;
    if (VERSION_PATTERN.test(manifest.contentVersion)) {
      if (!VERSION_PATTERN.test(storedContentVersion)) return invalidProgress(manifest);
      if (compareVersions(storedContentVersion, manifest.contentVersion) > 0)
        return futureProgress(manifest);
    }
  }
  const read = readBestResults(value.bestResults);
  if (!read) return invalidProgress(manifest);
  const normalized = normalizedResults(read, manifest, policy, storedContentVersion);
  if (!normalized) return invalidProgress(manifest);
  const progress = restoreProgress(normalized.bestResults, manifest);
  if (!progress) return invalidProgress(manifest);
  migrated ||= normalized.changed || value.contentVersion !== manifest.contentVersion;
  const current: ProgressDocument = {
    schemaVersion: 3,
    contentVersion: manifest.contentVersion,
    bestResults: normalized.bestResults,
  };
  return { ok: true, value: progress, migrated, document: current };
}
