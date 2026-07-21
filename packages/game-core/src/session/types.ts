import type { Placement } from "@sortoria/game-contracts";

export type SessionPhase = "sorting" | "errors_visible" | "completed";

export type CardSessionState = Readonly<{
  placement: Placement;
  rotation: number;
}>;

export type SessionState = Readonly<{
  schemaVersion: 1;
  levelId: string;
  seed: number;
  phase: SessionPhase;
  layoutProfile: LayoutProfile;
  cards: Readonly<Record<string, CardSessionState>>;
  checks: number;
  feedback: Readonly<Record<string, "incorrect">>;
}>;

export type LayoutProfile = Readonly<{
  initialContainerId: string;
  maxRotation: number;
}>;

export type MoveDestination = Readonly<{
  containerId: string;
  x: number;
  y: number;
  rotation: number;
}>;

export type MoveCardCommand = Readonly<{
  type: "move_card";
  cardId: string;
  destination: MoveDestination;
}>;

export type SessionCommand =
  | MoveCardCommand
  | Readonly<{ type: "check_session" }>
  | Readonly<{ type: "restart_session"; seed?: number | undefined }>;

export type SessionEvent =
  | Readonly<{ type: "card_moved"; cardId: string; containerId: string }>
  | Readonly<{
      type: "check_completed";
      checkNumber: number;
      correct: boolean;
      incorrectCardIds: readonly string[];
    }>
  | Readonly<{ type: "session_restarted"; seed: number }>;

export type CommandError = Readonly<{
  code:
    | "invalid_card"
    | "invalid_container"
    | "invalid_coordinate"
    | "invalid_rotation"
    | "invalid_seed"
    | "invalid_command"
    | "invalid_phase"
    | "incomplete"
    | "level_mismatch";
  subject?: string | undefined;
}>;

export type CommandResult =
  | Readonly<{ ok: true; state: SessionState; events: readonly SessionEvent[] }>
  | Readonly<{ ok: false; state: SessionState; error: CommandError }>;
