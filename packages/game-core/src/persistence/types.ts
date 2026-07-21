import type { ProgressState } from "../progress/types.js";

export const PROGRESS_SCHEMA_VERSION = 3 as const;
export const SETTINGS_SCHEMA_VERSION = 3 as const;

export type Settings = Readonly<{
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  reducedMotion: "system" | "on" | "off";
}>;

export type SettingsDocument = Settings & Readonly<{ schemaVersion: 3 }>;

export type ProgressDocument = Readonly<{
  schemaVersion: 3;
  contentVersion: string;
  bestResults: Readonly<Record<string, Readonly<{ checks: number }>>>;
}>;

export type ContentIdPolicy = Readonly<{
  levelAliases: Readonly<Record<string, string>>;
  removedLevelIds: readonly string[];
  replayAfterContentVersion: Readonly<Record<string, string>>;
}>;

export type DecodeFailure<T> = Readonly<{
  ok: false;
  reason: "invalid" | "future_version";
  fallback: T;
  originalDisposition: "quarantine" | "preserve";
}>;

export type DecodeSuccess<T> = Readonly<{
  ok: true;
  value: T;
  migrated: boolean;
  document: unknown;
}>;

export type DecodeResult<T> = DecodeSuccess<T> | DecodeFailure<T>;

export type ProgressDecodeResult = DecodeResult<ProgressState>;
export type SettingsDecodeResult = DecodeResult<Settings>;
