import type {
  PlatformFailure,
  PlatformOperation,
  ProgressStore,
  StoredDocument,
} from "../ports/index.js";

type StorageKeys = Readonly<{
  primary: string;
  backup: string;
  pending: string;
  quarantine: string;
}>;

function keysFor(namespace: string): StorageKeys {
  return {
    primary: `${namespace}.primary`,
    backup: `${namespace}.backup`,
    pending: `${namespace}.pending`,
    quarantine: `${namespace}.quarantine`,
  };
}

function failure(operation: PlatformOperation, cause: unknown): PlatformFailure {
  const name =
    typeof cause === "object" && cause !== null && "name" in cause
      ? String((cause as { name?: unknown }).name)
      : "";
  return {
    ok: false,
    kind:
      name === "QuotaExceededError"
        ? "quota"
        : name === "SecurityError" || name === "InvalidStateError"
          ? "unavailable"
          : "unknown",
    operation,
    cause,
  };
}

function parse(raw: string | null): StoredDocument {
  if (raw === null) return { status: "empty" };
  try {
    return { status: "value", value: JSON.parse(raw) as unknown };
  } catch {
    return { status: "corrupt", raw };
  }
}

function removeBestEffort(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Cleanup failure must not replace the original storage result.
  }
}

export function createBrowserProgressStore(
  storage: Storage,
  namespace = "sortoria.progress",
): ProgressStore {
  const keys = keysFor(namespace);
  return {
    async load() {
      try {
        let primaryRaw = storage.getItem(keys.primary);
        const backupRaw = storage.getItem(keys.backup);
        const pendingRaw = storage.getItem(keys.pending);
        if (primaryRaw === null && pendingRaw !== null) {
          storage.setItem(keys.primary, pendingRaw);
          primaryRaw = pendingRaw;
        }
        if (pendingRaw !== null) removeBestEffort(storage, keys.pending);
        return {
          ok: true,
          value: {
            primary: parse(primaryRaw),
            backup: parse(backupRaw),
          },
        };
      } catch (cause) {
        return failure("load", cause);
      }
    },

    async save(document) {
      let serialized: string;
      try {
        serialized = JSON.stringify(document);
        if (serialized === undefined) throw new TypeError("Progress document is not serializable");
      } catch (cause) {
        return { ok: false, kind: "serialization", operation: "save", cause };
      }
      try {
        storage.setItem(keys.pending, serialized);
        const current = storage.getItem(keys.primary);
        if (current !== null) storage.setItem(keys.backup, current);
        storage.setItem(keys.primary, serialized);
        removeBestEffort(storage, keys.pending);
        return { ok: true, value: undefined };
      } catch (cause) {
        removeBestEffort(storage, keys.pending);
        return failure("save", cause);
      }
    },

    async quarantinePrimary() {
      try {
        const current = storage.getItem(keys.primary);
        if (current !== null) {
          storage.setItem(keys.quarantine, current);
          storage.removeItem(keys.primary);
        }
        return { ok: true, value: undefined };
      } catch (cause) {
        return failure("save", cause);
      }
    },

    async clear() {
      try {
        for (const key of Object.values(keys)) storage.removeItem(key);
        return { ok: true, value: undefined };
      } catch (cause) {
        return failure("clear", cause);
      }
    },
  };
}
