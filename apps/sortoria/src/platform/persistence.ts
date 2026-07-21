import { type DecodeResult, decodeWithBackup } from "@sortoria/game-core";
import type { PlatformFailure, ProgressStore, StoredDocument } from "./ports/index.js";

export type PersistenceIssue =
  | PlatformFailure
  | Readonly<{ kind: "invalid" | "future_version" | "recovered_from_backup" }>;

export type PersistenceLoad<T> = Readonly<{
  value: T;
  source: "primary" | "backup" | "memory";
  writePolicy: "allow" | "preserve_existing";
  issue?: PersistenceIssue;
  maintenanceFailure?: PlatformFailure;
}>;

function decodedValue<T>(result: DecodeResult<T>): T {
  return result.ok ? result.value : result.fallback;
}

function input(document: StoredDocument): unknown {
  if (document.status === "value") return document.value;
  if (document.status === "corrupt") return document.raw;
  return null;
}

export async function loadWithMemoryFallback<T>(
  store: ProgressStore,
  decode: (document: unknown) => DecodeResult<T>,
): Promise<PersistenceLoad<T>> {
  const empty = decode(null);
  const stored = await store.load();
  if (!stored.ok)
    return {
      value: decodedValue(empty),
      source: "memory",
      writePolicy: "allow",
      issue: stored,
    };
  if (stored.value.primary.status === "empty" && stored.value.backup.status === "empty")
    return { value: decodedValue(empty), source: "memory", writePolicy: "allow" };
  const recovered = decodeWithBackup(
    input(stored.value.primary),
    input(stored.value.backup),
    decode,
  );
  if (recovered.result.ok) {
    if (recovered.source === "backup") {
      const quarantined = await store.quarantinePrimary();
      return {
        value: recovered.result.value,
        source: "backup",
        writePolicy: "allow",
        issue: { kind: "recovered_from_backup" },
        ...(quarantined.ok ? {} : { maintenanceFailure: quarantined }),
      };
    }
    return { value: recovered.result.value, source: "primary", writePolicy: "allow" };
  }
  const quarantined =
    recovered.result.reason === "invalid" || recovered.source === "backup"
      ? await store.quarantinePrimary()
      : undefined;
  return {
    value: recovered.result.fallback,
    source: "memory",
    writePolicy: recovered.result.reason === "future_version" ? "preserve_existing" : "allow",
    issue: { kind: recovered.result.reason },
    ...(quarantined?.ok === false ? { maintenanceFailure: quarantined } : {}),
  };
}
