import type { LevelDefinition, LocalizationKey } from "@sortoria/game-contracts";
import type { LifecyclePort } from "../../platform/ports/index.js";
import {
  bindDragToLifecycle,
  createDragController,
  type DragInteractionProfile,
} from "../table/input/index.js";
import { createTableRenderer } from "../table/rendering/index.js";
import type { GameplayController, GameplayModel } from "./controller.js";
import type { FeedbackPort } from "../feedback/index.js";
import "./gameplay.css";

export type GameplayCopy = Readonly<{
  tableLabel: string;
  trayLabel: string;
  incorrectLabel: string;
  checkLabel: string;
  incompleteStatus: (trayCount: number) => string;
  readyStatus: string;
  correctionStatus: (incorrectCount: number) => string;
  completedStatus: string;
  resultHeading: string;
  currentChecks: (checks: number) => string;
  bestChecks: (checks: number) => string;
  replayLabel: string;
  moveActionLabel: string;
  moveHeading: (card: string) => string;
  movedStatus: (card: string, destination: string) => string;
  cancelMoveLabel: string;
  explanationsLabel: string;
}>;

export interface GameplayView {
  back(): boolean;
  dispose(): void;
}

export type GameplayExplanationPolicy = (
  model: GameplayModel,
  level: LevelDefinition,
) => readonly LocalizationKey[];

export type GameplayNextAction = Readonly<{
  label: string;
  available(model: GameplayModel): boolean;
  select(): void;
}>;

function clear(element: Element): void {
  while (element.firstChild) element.firstChild.remove();
}

export function createGameplayView(
  options: Readonly<{
    document: Document;
    mount: HTMLElement;
    level: LevelDefinition;
    controller: GameplayController;
    copy: GameplayCopy;
    explanationPolicy: GameplayExplanationPolicy;
    nextAction?: GameplayNextAction;
    onReplay?: () => void;
    accessibleMove?: Readonly<{
      enabled(model: GameplayModel): boolean;
    }>;
    feedback?: FeedbackPort;
    lifecycle?: LifecyclePort;
    dragProfile?: (() => DragInteractionProfile) | undefined;
    resolveAsset?: ((assetId: string) => string | undefined) | undefined;
    localize(key: LocalizationKey): string;
  }>,
): GameplayView {
  const { document, mount, level, controller, copy, localize } = options;
  document.body.classList.add("gameplay-viewport");
  clear(mount);
  const root = document.createElement("main");
  root.className = "gameplay";
  const tableMount = document.createElement("div");
  const controls = document.createElement("section");
  controls.className = "gameplay__controls";
  controls.tabIndex = 0;
  const status = document.createElement("p");
  status.className = "gameplay__status";
  status.dataset.testid = "gameplay-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const check = document.createElement("button");
  check.type = "button";
  check.dataset.testid = "check-session";
  check.textContent = copy.checkLabel;
  const result = document.createElement("section");
  result.className = "gameplay-result";
  result.dataset.testid = "gameplay-result";
  const resultHeading = document.createElement("h2");
  resultHeading.tabIndex = -1;
  resultHeading.textContent = copy.resultHeading;
  const score = document.createElement("p");
  score.dataset.testid = "gameplay-score";
  const completion = document.createElement("p");
  completion.dataset.testid = "gameplay-completion";
  const explanations = document.createElement("ul");
  explanations.dataset.testid = "gameplay-explanations";
  explanations.setAttribute("aria-label", copy.explanationsLabel);
  const replay = document.createElement("button");
  replay.type = "button";
  replay.dataset.testid = "replay-session";
  replay.textContent = copy.replayLabel;
  const next = document.createElement("button");
  next.type = "button";
  next.dataset.testid = "next-level";
  next.textContent = options.nextAction?.label ?? "";
  result.append(resultHeading, completion, score, replay, next);
  const movePanel = document.createElement("section");
  movePanel.dataset.testid = "accessible-move";
  movePanel.hidden = true;
  const moveAnnouncement = document.createElement("p");
  moveAnnouncement.dataset.testid = "move-announcement";
  moveAnnouncement.setAttribute("role", "status");
  moveAnnouncement.setAttribute("aria-live", "polite");
  controls.append(status, check, explanations, result, movePanel, moveAnnouncement);
  root.append(tableMount, controls);
  mount.append(root);

  const renderer = createTableRenderer(document, tableMount);
  let previousStatus: GameplayModel["status"] | undefined;
  let dragActive = false;
  const render = (model: GameplayModel): void => {
    const accessibleMoveEnabled = options.accessibleMove?.enabled(model) ?? false;
    renderer.update({
      level,
      session: model.session,
      copy: {
        incorrectLabel: copy.incorrectLabel,
        tableLabel: copy.tableLabel,
        trayLabel: copy.trayLabel,
        ...(accessibleMoveEnabled ? { moveActionLabel: copy.moveActionLabel } : {}),
      },
      localize,
      ...(options.resolveAsset ? { resolveAsset: options.resolveAsset } : {}),
    });
    check.disabled = dragActive || !model.canCheck;
    status.textContent =
      model.status === "completed"
        ? copy.completedStatus
        : model.status === "needs_correction"
          ? copy.correctionStatus(model.incorrectCount)
          : model.canCheck
            ? copy.readyStatus
            : copy.incompleteStatus(model.trayCount);
    result.hidden = model.status !== "completed";
    const explanationKeys = options.explanationPolicy(model, level);
    explanations.hidden = explanationKeys.length === 0;
    clear(explanations);
    for (const key of explanationKeys) {
      const item = document.createElement("li");
      item.textContent = localize(key);
      explanations.append(item);
    }
    const nextAvailable = options.nextAction?.available(model) ?? false;
    next.hidden = !nextAvailable;
    next.disabled = !nextAvailable;
    if (model.status === "completed") {
      completion.textContent = localize(level.completionKey);
      score.textContent = `${copy.currentChecks(model.session.checks)} ${copy.bestChecks(
        model.bestChecks ?? model.session.checks,
      )}`;
      if (previousStatus !== "completed") resultHeading.focus({ preventScroll: true });
    }
    if (!accessibleMoveEnabled) movePanel.hidden = true;
    previousStatus = model.status;
  };
  const unsubscribe = controller.subscribe(render);
  const drag = createDragController({
    document,
    root: tableMount,
    profile: options.dragProfile,
    canStart: () => controller.model().status !== "completed",
    onActiveChange: (active) => {
      dragActive = active;
      check.disabled = dragActive || !controller.model().canCheck;
    },
    feedback: {
      notify(event) {
        if (event.type === "drag_started") options.feedback?.notify({ type: "card_lifted" });
        if (event.type === "drop_target_changed" && event.containerId)
          options.feedback?.notify({ type: "drop_target_entered" });
        if (event.type === "card_landed")
          options.feedback?.notify({ type: "card_dropped", impact: event.impact });
        if (event.type === "drop_rejected") options.feedback?.notify({ type: "card_returned" });
        if (event.type === "drag_cancelled") options.feedback?.notify({ type: "card_returned" });
      },
    },
    onDrop: async (intent, { signal }) => !signal.aborted && controller.move(intent),
  });
  const unbindDragLifecycle = options.lifecycle
    ? bindDragToLifecycle(drag, options.lifecycle)
    : undefined;
  const onCheck = (): void => {
    if (dragActive || !controller.check()) return;
    if (controller.model().status === "needs_correction") {
      options.feedback?.notify({ type: "check_incorrect" });
      tableMount.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    } else if (controller.model().status === "completed") {
      options.feedback?.notify({ type: "level_completed" });
    }
  };
  const onReplay = (): void => {
    if (options.onReplay) {
      options.onReplay();
      return;
    }
    if (controller.replay()) tableMount.querySelector<HTMLElement>("[data-card-id]")?.focus();
  };
  const onNext = (): void => {
    if (options.nextAction?.available(controller.model())) options.nextAction.select();
  };
  let selectedCardId: string | null = null;
  const closeMove = (): void => {
    movePanel.hidden = true;
    const cardId = selectedCardId;
    selectedCardId = null;
    if (cardId)
      tableMount.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(cardId)}"]`)?.focus();
  };
  const unbindTransientLifecycle = options.lifecycle?.subscribe((state) => {
    if (state === "background" && !movePanel.hidden) closeMove();
  });
  const openMove = (cardId: string): void => {
    const model = controller.model();
    if (!options.accessibleMove?.enabled(model)) return;
    const definition = level.cards.find(({ id }) => id === cardId);
    const card = model.session.cards[cardId];
    if (!definition || !card) return;
    selectedCardId = cardId;
    clear(movePanel);
    movePanel.hidden = false;
    movePanel.setAttribute("role", "dialog");
    movePanel.setAttribute("aria-modal", "false");
    const heading = document.createElement("h2");
    heading.id = "accessible-move-heading";
    heading.tabIndex = -1;
    heading.textContent = copy.moveHeading(localize(definition.titleKey));
    movePanel.setAttribute("aria-labelledby", heading.id);
    movePanel.append(heading);
    const destinations = [
      { id: model.session.layoutProfile.initialContainerId, label: copy.trayLabel },
      ...level.categories.map((category) => ({
        id: category.id,
        label: localize(category.titleKey),
      })),
    ];
    for (const destination of destinations) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.textContent = destination.label;
      choice.dataset.destinationId = destination.id;
      choice.addEventListener("click", () => {
        if (
          controller.move({
            cardId,
            containerId: destination.id,
            x: card.placement.x,
            y: card.placement.y,
          })
        ) {
          options.feedback?.notify({ type: "card_dropped" });
          moveAnnouncement.textContent = copy.movedStatus(
            localize(definition.titleKey),
            destination.label,
          );
        }
        closeMove();
      });
      movePanel.append(choice);
    }
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = copy.cancelMoveLabel;
    cancel.addEventListener("click", closeMove);
    movePanel.append(cancel);
    heading.focus();
  };
  const onTableClick = (event: MouseEvent): void => {
    const card = (event.target as Element | null)?.closest<HTMLElement>("[data-card-id]");
    const cardId = card?.dataset.cardId;
    if (cardId) openMove(cardId);
  };
  const onMoveKeydown = (event: KeyboardEvent): void => {
    if (!movePanel.hidden && event.key === "Escape") {
      event.preventDefault();
      closeMove();
    }
  };
  check.addEventListener("click", onCheck);
  replay.addEventListener("click", onReplay);
  next.addEventListener("click", onNext);
  tableMount.addEventListener("click", onTableClick);
  movePanel.addEventListener("keydown", onMoveKeydown);
  render(controller.model());
  return {
    back() {
      if (movePanel.hidden) return false;
      closeMove();
      return true;
    },
    dispose() {
      drag.dispose();
      unbindDragLifecycle?.();
      unbindTransientLifecycle?.();
      unsubscribe();
      check.removeEventListener("click", onCheck);
      replay.removeEventListener("click", onReplay);
      next.removeEventListener("click", onNext);
      tableMount.removeEventListener("click", onTableClick);
      movePanel.removeEventListener("keydown", onMoveKeydown);
      renderer.dispose();
      clear(mount);
      document.body.classList.remove("gameplay-viewport");
    },
  };
}
