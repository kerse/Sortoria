export {
  DEFAULT_LAYOUT_PROFILE,
  createSession,
  dispatchSession,
  normalizeZOrder,
} from "./session/session.js";
export { createProgress, recordCompletion } from "./progress/progress.js";
export { decodeProgress, encodeProgress } from "./persistence/progress.js";
export { decodeWithBackup } from "./persistence/recovery.js";
export { DEFAULT_SETTINGS, decodeSettings, encodeSettings } from "./persistence/settings.js";
export {
  PROGRESS_SCHEMA_VERSION,
  SETTINGS_SCHEMA_VERSION,
} from "./persistence/types.js";
export type {
  ContentIdPolicy,
  DecodeFailure,
  DecodeResult,
  DecodeSuccess,
  ProgressDecodeResult,
  ProgressDocument,
  Settings,
  SettingsDecodeResult,
  SettingsDocument,
} from "./persistence/types.js";
export type { RecoveryResult } from "./persistence/recovery.js";
export type {
  BestResult,
  Completion,
  ProgressError,
  ProgressEvent,
  ProgressResult,
  ProgressState,
} from "./progress/types.js";
export type {
  CardSessionState,
  CommandError,
  CommandResult,
  LayoutProfile,
  MoveCardCommand,
  MoveDestination,
  SessionCommand,
  SessionEvent,
  SessionPhase,
  SessionState,
} from "./session/types.js";

/** Compatibility seam for the foundation shell; removed when APP-01 adopts SessionState. */
export type CoreFoundation = Readonly<{
  contract: Readonly<{ version: 1 }>;
  runtime: "node-compatible";
}>;
