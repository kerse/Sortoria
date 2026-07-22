import type { ContentManifest, LevelDefinition } from "@sortoria/game-contracts";
import {
  createProgress,
  createSession,
  dispatchSession,
  type ProgressState,
  recordCompletion,
  type SessionState,
} from "@sortoria/game-core";
import type { DropIntent } from "../table/input/index.js";

export type GameplayStatus = "sorting" | "needs_correction" | "completed";

export type GameplayModel = Readonly<{
  session: SessionState;
  progress: ProgressState;
  status: GameplayStatus;
  trayCount: number;
  incorrectCount: number;
  canCheck: boolean;
  bestChecks: number | null;
}>;

export interface GameplayController {
  model(): GameplayModel;
  move(intent: DropIntent): boolean;
  check(): boolean;
  replay(seed?: number): boolean;
  subscribe(listener: (model: GameplayModel) => void): () => void;
}

function present(
  level: LevelDefinition,
  session: SessionState,
  progress: ProgressState,
): GameplayModel {
  const trayCount = Object.values(session.cards).filter(
    ({ placement }) => placement.containerId === session.layoutProfile.initialContainerId,
  ).length;
  const incorrectCount = Object.keys(session.feedback).length;
  return {
    session,
    progress,
    status:
      session.phase === "completed"
        ? "completed"
        : session.phase === "errors_visible"
          ? "needs_correction"
          : "sorting",
    trayCount,
    incorrectCount,
    canCheck: trayCount === 0 && session.phase !== "completed",
    bestChecks: progress.bestResults[level.id]?.checks ?? null,
  };
}

export function createGameplayController(
  options: Readonly<{
    level: LevelDefinition;
    manifest: ContentManifest;
    seed: number;
    progress?: ProgressState;
    session?: SessionState;
  }>,
): GameplayController {
  const { level, manifest } = options;
  let session = options.session ?? createSession(level, options.seed);
  if (session.levelId !== level.id) throw new RangeError("Gameplay level and session must match");
  let progress = options.progress ?? createProgress(manifest);
  const listeners = new Set<(model: GameplayModel) => void>();
  const model = (): GameplayModel => present(level, session, progress);
  const publish = (): void => {
    const current = model();
    for (const listener of listeners) listener(current);
  };
  return {
    model,
    move(intent) {
      const current = session.cards[intent.cardId];
      if (!current) return false;
      const result = dispatchSession(session, level, {
        type: "move_card",
        cardId: intent.cardId,
        destination: {
          containerId: intent.containerId,
          x: intent.x,
          y: intent.y,
          rotation: Math.max(
            -session.layoutProfile.maxRotation,
            Math.min(session.layoutProfile.maxRotation, intent.rotation ?? current.rotation),
          ),
        },
      });
      if (!result.ok) return false;
      session = result.state;
      publish();
      return true;
    },
    check() {
      const result = dispatchSession(session, level, { type: "check_session" });
      if (!result.ok) return false;
      session = result.state;
      if (session.phase === "completed") {
        const completion = recordCompletion(progress, manifest, {
          levelId: level.id,
          checks: session.checks,
        });
        if (completion.ok) progress = completion.state;
      }
      publish();
      return true;
    },
    replay(seed) {
      const result = dispatchSession(session, level, { type: "restart_session", seed });
      if (!result.ok) return false;
      session = result.state;
      publish();
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
