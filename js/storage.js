import { LEVELS } from "./levels.js";

export const PROGRESS_KEY = "sortwise.progress.v1";
export const PROGRESS_VERSION = 1;

const VALID_LEVEL_IDS = new Set(LEVELS.map((level) => level.id));
const VALID_STATUSES = new Set(["solved", "perfect"]);
let memoryProgress = createEmptyProgress();
let lastWarning = "";

export function createEmptyProgress() {
  return { version: PROGRESS_VERSION, completedLevels: {} };
}

function isIsoDate(value) {
  if (typeof value !== "string") return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

export function isValidProgress(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (value.version !== PROGRESS_VERSION) return false;
  if (!value.completedLevels || typeof value.completedLevels !== "object" || Array.isArray(value.completedLevels)) return false;
  if (Object.keys(value).some((key) => !["version", "completedLevels"].includes(key))) return false;

  return Object.entries(value.completedLevels).every(([levelId, entry]) => {
    if (!VALID_LEVEL_IDS.has(levelId) || !entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const keys = Object.keys(entry);
    if (keys.some((key) => !["status", "bestChecks", "completedAt", "lastPlayedAt"].includes(key))) return false;
    return VALID_STATUSES.has(entry.status)
      && Number.isInteger(entry.bestChecks)
      && entry.bestChecks >= 1
      && isIsoDate(entry.completedAt)
      && (entry.lastPlayedAt === undefined || isIsoDate(entry.lastPlayedAt));
  });
}

function clone(value) {
  return structuredClone(value);
}

function getStorage(storage) {
  if (storage) return storage;
  return window.localStorage;
}

export function getStorageWarning() {
  return lastWarning;
}

export function loadProgress({ storage } = {}) {
  let raw;
  try {
    raw = getStorage(storage).getItem(PROGRESS_KEY);
  } catch {
    lastWarning = "Progress cannot be stored right now; this session will continue in memory.";
    return clone(memoryProgress);
  }
  if (raw === null) {
    lastWarning = "";
    memoryProgress = createEmptyProgress();
    return clone(memoryProgress);
  }
  try {
    const parsed = JSON.parse(raw);
    if (!isValidProgress(parsed)) {
      lastWarning = "Saved progress was invalid and has been reset safely.";
      memoryProgress = createEmptyProgress();
      return clone(memoryProgress);
    }
    lastWarning = "";
    memoryProgress = clone(parsed);
    return clone(parsed);
  } catch {
    lastWarning = "Saved progress was invalid and has been reset safely.";
    memoryProgress = createEmptyProgress();
    return clone(memoryProgress);
  }
}

function persist(progress, storage) {
  memoryProgress = clone(progress);
  try {
    getStorage(storage).setItem(PROGRESS_KEY, JSON.stringify(progress));
    lastWarning = "";
  } catch {
    lastWarning = "Progress cannot be stored right now; this session will continue in memory.";
  }
  return clone(progress);
}

export function recordCompletion(progress, levelId, status, checks, { storage, now = () => new Date() } = {}) {
  if (!isValidProgress(progress)) throw new TypeError("A valid progress document is required");
  if (!VALID_LEVEL_IDS.has(levelId)) throw new RangeError(`Unknown level id: ${levelId}`);
  if (!VALID_STATUSES.has(status)) throw new RangeError(`Invalid completion status: ${status}`);
  if (!Number.isInteger(checks) || checks < 1) throw new RangeError("checks must be a positive integer");

  const next = clone(progress);
  const previous = next.completedLevels[levelId];
  const rank = { solved: 1, perfect: 2 };
  const timestamp = now().toISOString();
  next.completedLevels[levelId] = {
    status: previous && rank[previous.status] > rank[status] ? previous.status : status,
    bestChecks: previous ? Math.min(previous.bestChecks, checks) : checks,
    completedAt: previous?.completedAt ?? timestamp,
    lastPlayedAt: timestamp,
  };
  return persist(next, storage);
}

export function clearProgress({ storage } = {}) {
  memoryProgress = createEmptyProgress();
  try {
    getStorage(storage).removeItem(PROGRESS_KEY);
    lastWarning = "";
  } catch {
    lastWarning = "Stored progress could not be removed, but this session was reset.";
  }
  return clone(memoryProgress);
}

export function projectCompletedLevels(progress) {
  return Object.fromEntries(Object.entries(progress.completedLevels).map(([levelId, entry]) => [levelId, {
    started: true,
    bestResult: entry.status,
    bestChecks: entry.bestChecks,
    completedAt: entry.completedAt,
    lastPlayedAt: entry.lastPlayedAt,
  }]));
}
