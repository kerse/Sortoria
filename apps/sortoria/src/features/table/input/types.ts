export type DropIntent = Readonly<{
  cardId: string;
  containerId: string;
  x: number;
  y: number;
}>;

export type DropContext = Readonly<{ signal: AbortSignal }>;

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
