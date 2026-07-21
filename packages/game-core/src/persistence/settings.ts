import { hasExactKeys, isBoolean, isRecord, schemaVersion } from "./guards.js";
import {
  SETTINGS_SCHEMA_VERSION,
  type DecodeResult,
  type Settings,
  type SettingsDocument,
} from "./types.js";

export const DEFAULT_SETTINGS: Settings = {
  soundEnabled: true,
  hapticsEnabled: true,
  reducedMotion: "system",
};

function isMotion(value: unknown): value is Settings["reducedMotion"] {
  return value === "system" || value === "on" || value === "off";
}

function currentDocument(value: unknown): value is SettingsDocument {
  return (
    isRecord(value) &&
    hasExactKeys(value, ["schemaVersion", "soundEnabled", "hapticsEnabled", "reducedMotion"]) &&
    value.schemaVersion === SETTINGS_SCHEMA_VERSION &&
    isBoolean(value.soundEnabled) &&
    isBoolean(value.hapticsEnabled) &&
    isMotion(value.reducedMotion)
  );
}

function migrateV1(value: Record<string, unknown>): Record<string, unknown> | undefined {
  if (
    !hasExactKeys(value, ["schemaVersion", "mute", "haptics"]) ||
    !isBoolean(value.mute) ||
    !isBoolean(value.haptics)
  )
    return undefined;
  return {
    schemaVersion: 2,
    soundEnabled: !value.mute,
    hapticsEnabled: value.haptics,
  };
}

function migrateV2(value: Record<string, unknown>): Record<string, unknown> | undefined {
  if (
    !hasExactKeys(value, ["schemaVersion", "soundEnabled", "hapticsEnabled"]) ||
    !isBoolean(value.soundEnabled) ||
    !isBoolean(value.hapticsEnabled)
  )
    return undefined;
  return { ...value, schemaVersion: 3, reducedMotion: "system" };
}

export function encodeSettings(settings: Settings): SettingsDocument {
  return { schemaVersion: 3, ...settings };
}

export function decodeSettings(document: unknown): DecodeResult<Settings> {
  const version = schemaVersion(document);
  if (version !== undefined && version > SETTINGS_SCHEMA_VERSION)
    return {
      ok: false,
      reason: "future_version",
      fallback: DEFAULT_SETTINGS,
      originalDisposition: "preserve",
    };
  if (!isRecord(document) || version === undefined)
    return {
      ok: false,
      reason: "invalid",
      fallback: DEFAULT_SETTINGS,
      originalDisposition: "quarantine",
    };

  let value = document;
  let migrated = false;
  if (version === 1) {
    const next = migrateV1(value);
    if (!next) return invalidSettings();
    value = next;
    migrated = true;
  }
  if (value.schemaVersion === 2) {
    const next = migrateV2(value);
    if (!next) return invalidSettings();
    value = next;
    migrated = true;
  }
  if (!currentDocument(value)) return invalidSettings();
  return {
    ok: true,
    value: {
      soundEnabled: value.soundEnabled,
      hapticsEnabled: value.hapticsEnabled,
      reducedMotion: value.reducedMotion,
    },
    migrated,
    document: value,
  };
}

function invalidSettings(): DecodeResult<Settings> {
  return {
    ok: false,
    reason: "invalid",
    fallback: DEFAULT_SETTINGS,
    originalDisposition: "quarantine",
  };
}
