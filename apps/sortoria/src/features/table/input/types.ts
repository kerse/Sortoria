export type DropIntent = Readonly<{
  cardId: string;
  containerId: string;
  x: number;
  y: number;
}>;

export type DropContext = Readonly<{ signal: AbortSignal }>;

export type DragPointerType = "mouse" | "pen" | "touch";

export type DragInteractionProfile = Readonly<{
  activationDistance: Readonly<Record<DragPointerType, number>>;
  followMode: "direct" | "smoothed";
  inertia: Readonly<{
    enabled: boolean;
    sampleWindowMs: number;
    minimumReleaseVelocity: number;
    distanceGainMs: number;
    maximumDistance: number;
    maximumDurationMs: number;
    affectsTarget: boolean;
  }>;
  correction: Readonly<{
    landingDistance: number;
    landingDurationMs: number;
    landingHoldMs: number;
    durationMs: number;
  }>;
}>;

export const BASELINE_DRAG_INTERACTION_PROFILE: DragInteractionProfile = Object.freeze({
  activationDistance: Object.freeze({ touch: 3, mouse: 8, pen: 8 }),
  followMode: "direct",
  inertia: Object.freeze({
    enabled: true,
    sampleWindowMs: 70,
    minimumReleaseVelocity: 0.4,
    distanceGainMs: 140,
    maximumDistance: 160,
    maximumDurationMs: 160,
    affectsTarget: true,
  }),
  correction: Object.freeze({
    landingDistance: 18,
    landingDurationMs: 120,
    landingHoldMs: 140,
    durationMs: 220,
  }),
});

export type DragFeedback =
  | Readonly<{ type: "drag_started"; cardId: string }>
  | Readonly<{ type: "drop_target_changed"; cardId: string; containerId: string | null }>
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
  canStart?(cardId: string): boolean;
  onDrop(intent: DropIntent, context: DropContext): boolean | Promise<boolean>;
}>;

export interface DragController {
  readonly active: boolean;
  cancel(): void;
  dispose(): void;
}
