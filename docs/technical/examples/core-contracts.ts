/**
 * DEC-01 proof: these public contracts compile with no DOM library.
 * Runtime implementations belong to later tasks.
 */

export type Brand<Value, Name extends string> = Value & {
  readonly __brand: Name;
};

export type CardId = Brand<string, "CardId">;
export type ContainerId = Brand<string, "ContainerId">;
export type LevelId = Brand<string, "LevelId">;
export type Seed = Brand<number, "Seed">;
export type LogicalCoordinate = Brand<number, "LogicalCoordinate">;

export type Placement = Readonly<{
  containerId: ContainerId;
  x: LogicalCoordinate;
  y: LogicalCoordinate;
  z: number;
}>;

export type LevelDefinition = Readonly<{
  id: LevelId;
  contentVersion: string;
  cardIds: readonly CardId[];
  containerIds: readonly ContainerId[];
}>;

export type GamePhase = "sorting" | "errors_visible" | "completed";

export type GameState = Readonly<{
  schemaVersion: 1;
  levelId: LevelId;
  contentVersion: string;
  phase: GamePhase;
  placements: Readonly<Record<CardId, Placement>>;
}>;

export type GameCommand =
  | Readonly<{ type: "card_moved"; cardId: CardId; destination: Placement }>
  | Readonly<{ type: "check_requested" }>
  | Readonly<{ type: "restart_requested" }>;

export type DomainEvent =
  | Readonly<{ type: "card_moved"; cardId: CardId }>
  | Readonly<{ type: "check_completed"; correct: boolean }>
  | Readonly<{ type: "session_restarted" }>;

export type CommandError = Readonly<{
  code: "invalid_card" | "invalid_container" | "invalid_phase";
}>;

export type CommandResult =
  | Readonly<{ ok: true; state: GameState; events: readonly DomainEvent[] }>
  | Readonly<{ ok: false; state: GameState; error: CommandError }>;

export type RestoreResult =
  | Readonly<{ ok: true; state: GameState; migrated: boolean }>
  | Readonly<{
      ok: false;
      reason: "invalid" | "future_version" | "level_mismatch";
    }>;

export interface GameCore {
  createSession(level: LevelDefinition, seed: Seed): GameState;
  dispatch(state: GameState, level: LevelDefinition, command: GameCommand): CommandResult;
  restoreSession(document: unknown, level: LevelDefinition): RestoreResult;
}
