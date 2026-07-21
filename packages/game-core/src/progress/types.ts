export type BestResult = Readonly<{ checks: number }>;

export type ProgressState = Readonly<{
  schemaVersion: 1;
  bestResults: Readonly<Record<string, BestResult>>;
  unlockedPackIds: readonly string[];
}>;

export type Completion = Readonly<{ levelId: string; checks: number }>;

export type ProgressEvent =
  | Readonly<{ type: "completion_recorded"; levelId: string; improved: boolean }>
  | Readonly<{ type: "pack_unlocked"; packId: string }>;

export type ProgressError = Readonly<{
  code: "invalid_level" | "invalid_result" | "locked_level";
  subject?: string | undefined;
}>;

export type ProgressResult =
  | Readonly<{ ok: true; state: ProgressState; events: readonly ProgressEvent[] }>
  | Readonly<{ ok: false; state: ProgressState; error: ProgressError }>;
