export type DropIntent = Readonly<{
  cardId: string;
  containerId: string;
  x: number;
  y: number;
  rotation?: number;
}>;

export type DropContext = Readonly<{ signal: AbortSignal }>;

export type DragPointerType = "mouse" | "pen" | "touch";

export type DragInteractionProfile = Readonly<{
  activationDistance: Readonly<Record<DragPointerType, number>>;
  followMode: "direct" | "smoothed";
  boundaryMode?: "return" | "bounce";
  rotationEnabled?: boolean;
  /** Restore a small resting angle after a throw; false preserves the landing orientation. */
  rotationReturnEnabled?: boolean;
  inertia: Readonly<{
    enabled: boolean;
    sampleWindowMs: number;
    minimumReleaseVelocity: number;
    maximumReleaseVelocity: number;
    airDragPerSecond: number;
    minimumFlightDurationMs: number;
    maximumFlightDurationMs: number;
    maximumFlightDistance: number;
  }>;
  material: Readonly<{
    liftScale: number;
    placementRotationJitterDegrees: number;
    throwRotationJitterDegrees: number;
    surfaceVelocityTransfer: number;
    surfaceFriction: number;
    maximumSlideDistance: number;
    maximumSlideDurationMs: number;
  }>;
  correction: Readonly<{
    landingHoldMs: number;
    speed: number;
    minimumDurationMs: number;
    maximumDurationMs: number;
  }>;
}>;

export const BASELINE_DRAG_INTERACTION_PROFILE: DragInteractionProfile = Object.freeze({
  activationDistance: Object.freeze({ touch: 3, mouse: 8, pen: 8 }),
  followMode: "direct",
  boundaryMode: "return",
  inertia: Object.freeze({
    enabled: true,
    sampleWindowMs: 90,
    minimumReleaseVelocity: 0.18,
    maximumReleaseVelocity: 6,
    airDragPerSecond: 2.2,
    minimumFlightDurationMs: 180,
    maximumFlightDurationMs: 420,
    maximumFlightDistance: 700,
  }),
  material: Object.freeze({
    liftScale: 0.055,
    placementRotationJitterDegrees: 0.6,
    throwRotationJitterDegrees: 5.5,
    surfaceVelocityTransfer: 1,
    surfaceFriction: 0.0035,
    maximumSlideDistance: 280,
    maximumSlideDurationMs: 400,
  }),
  correction: Object.freeze({
    landingHoldMs: 300,
    speed: 0.75,
    minimumDurationMs: 260,
    maximumDurationMs: 900,
  }),
});

export type DragFeedback =
  | Readonly<{ type: "drag_started"; cardId: string }>
  | Readonly<{ type: "drop_target_changed"; cardId: string; containerId: string | null }>
  | Readonly<{ type: "card_landed"; cardId: string; impact: number }>
  | Readonly<{ type: "drop_committed"; cardId: string; containerId: string }>
  | Readonly<{ type: "drop_rejected"; cardId: string; reason: "miss" | "handler" }>
  | Readonly<{ type: "drag_cancelled"; cardId: string }>;

export interface DragFeedbackPort {
  notify(feedback: DragFeedback): void;
}

export type DragControllerOptions = Readonly<{
  document: Document;
  root: HTMLElement;
  profile?: DragInteractionProfile | (() => DragInteractionProfile) | undefined;
  /** @deprecated Use profile.activationDistance instead. */
  threshold?: number | undefined;
  feedbackThrottleMs?: number | undefined;
  autoScrollEdge?: number | undefined;
  autoScrollStep?: number | undefined;
  feedback?: DragFeedbackPort | undefined;
  onActiveChange?(active: boolean): void;
  canStart?(cardId: string): boolean;
  onDrop(intent: DropIntent, context: DropContext): boolean | Promise<boolean>;
}>;

export interface DragController {
  readonly active: boolean;
  cancel(): void;
  dispose(): void;
}
