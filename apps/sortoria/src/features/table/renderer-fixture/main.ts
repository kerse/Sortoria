import alphaLeafUrl from "./assets/alpha-leaf.png?url";
import type { LevelDefinition, LocalizationKey } from "@sortoria/game-contracts";
import type { SessionState } from "@sortoria/game-core";
import {
  BASELINE_DRAG_INTERACTION_PROFILE,
  createDragController,
  type DragFeedback,
  type DropIntent,
} from "../input/index.js";
import { createTableRenderer } from "../rendering/index.js";
import "../../../theme.css";

const parameters = new URLSearchParams(window.location.search);
if (parameters.get("fontScale") === "2") document.documentElement.style.fontSize = "200%";
const pseudo = parameters.get("pseudo") === "1";
const unsafe = parameters.get("unsafe") === "1";
const slowDropParameter = parameters.get("slowDropMs");
const configuredSlowDropMs = slowDropParameter === null ? Number.NaN : Number(slowDropParameter);
const slowDrop = parameters.get("slowDrop") === "1" || Number.isFinite(configuredSlowDropMs);
const slowDropMs = Number.isFinite(configuredSlowDropMs) ? Math.max(0, configuredSlowDropMs) : 120;
const rejectDrop = parameters.get("rejectDrop") === "1";
const inertiaEnabled = parameters.get("inertia") !== "0";
const landingHoldParameter = parameters.get("landingHold");
const correctionDurationParameter = parameters.get("correctionDuration");
const landingHold = landingHoldParameter === null ? Number.NaN : Number(landingHoldParameter);
const correctionDuration =
  correctionDurationParameter === null ? Number.NaN : Number(correctionDurationParameter);

const cutoutFixture = parameters.get("cutout") === "1";
const shapes = ["rectangle", "circle", "portrait", "flag", "cutout"] as const;
const cards: LevelDefinition["cards"] = Array.from(
  { length: cutoutFixture ? 2 : 18 },
  (_, index) => ({
    id: `fixture_card_${index}`,
    titleKey: `cards.fixture_${index}.title`,
    correctCategoryId: index % 2 === 0 ? "food" : "not_food",
    explanationKey: `cards.fixture_${index}.explanation`,
    visual: {
      kind: "image",
      assetId: `fixture_asset_${index}`,
      shape: cutoutFixture
        ? index === 0
          ? "rectangle"
          : "cutout"
        : (shapes[index % shapes.length] ?? "rectangle"),
      altKey: `cards.fixture_${index}.alt`,
    },
  }),
);

const level: LevelDefinition = {
  id: "renderer_fixture",
  packId: "renderer_fixture_pack",
  order: 0,
  titleKey: "levels.renderer_fixture.title",
  difficulty: 1,
  mode: "single_category",
  categories: [
    { id: "food", titleKey: "categories.food", order: 0 },
    { id: "not_food", titleKey: "categories.not_food", order: 1 },
  ],
  cards,
  completionKey: "levels.renderer_fixture.completion",
};

function placement(index: number, containerId = "table") {
  if (cutoutFixture) return { placement: { containerId, x: 5000, y: 5000, z: index }, rotation: 0 };
  const edge = index < 5 ? 0 : index < 10 ? 10_000 : undefined;
  const overlap = index >= 16;
  return {
    placement: {
      containerId,
      x: edge ?? (overlap ? 5000 : (index * 2711) % 10_001),
      y: edge ?? (overlap ? 5000 : (index * 1877) % 10_001),
      z: index,
    },
    rotation: index % 2 === 0 ? -8 : 8,
  } as const;
}

let session: SessionState = {
  schemaVersion: 1,
  levelId: level.id,
  seed: 7,
  phase: "sorting",
  layoutProfile: { initialContainerId: "table", maxRotation: 8 },
  cards: Object.fromEntries(cards.map(({ id }, index) => [id, placement(index)])),
  checks: 0,
  feedback: {},
};

const strings: Readonly<Record<string, string>> = {
  "levels.renderer_fixture.title": "Renderer fixture",
  "categories.food": "Food",
  "categories.not_food": "Not food",
};
function localize(key: LocalizationKey): string {
  if (unsafe && key === "cards.fixture_0.title") return '<img src=x onerror="alert(1)">';
  const value = strings[key] ?? key.replaceAll(".", " ");
  return pseudo ? `⟦ ${value} — expanded localization sample ⟧` : value;
}

const root = document.querySelector<HTMLElement>("#renderer-root");
if (!root) throw new Error("Missing renderer fixture root");
const renderer = createTableRenderer(document, root);
function render(): void {
  renderer.update({
    level,
    session,
    copy: {
      incorrectLabel: pseudo ? "⟦ Incorrect placement ⟧" : "Incorrect placement",
      tableLabel: pseudo ? "⟦ Sorting table expanded label ⟧" : "Sorting table",
      trayLabel: pseudo ? "⟦ Cards waiting to be sorted ⟧" : "Cards",
    },
    localize,
    ...(cutoutFixture
      ? {
          resolveAsset: (assetId: string) =>
            assetId === "fixture_asset_0"
              ? undefined
              : parameters.get("imageSlow") === "1"
                ? "/delayed-cutout.png"
                : parameters.get("imageError") === "1"
                  ? "missing-cutout.png"
                  : alphaLeafUrl,
        }
      : {}),
  });
}
render();
const dragEvents: DragFeedback[] = [];
let lastDrop: DropIntent | null = null;
const drops: DropIntent[] = [];

function waitForDropDelay(signal: AbortSignal): Promise<boolean> {
  if (!slowDrop) return Promise.resolve(!signal.aborted);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, slowDropMs);
    const onAbort = (): void => {
      clearTimeout(timer);
      resolve(false);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

const controller = createDragController({
  document,
  root,
  profile: {
    ...BASELINE_DRAG_INTERACTION_PROFILE,
    boundaryMode: parameters.get("boundary") === "bounce" ? "bounce" : "return",
    inertia: { ...BASELINE_DRAG_INTERACTION_PROFILE.inertia, enabled: inertiaEnabled },
    material: BASELINE_DRAG_INTERACTION_PROFILE.material,
    correction: {
      landingHoldMs: Number.isFinite(landingHold)
        ? landingHold
        : BASELINE_DRAG_INTERACTION_PROFILE.correction.landingHoldMs,
      speed: BASELINE_DRAG_INTERACTION_PROFILE.correction.speed,
      minimumDurationMs: Number.isFinite(correctionDuration)
        ? correctionDuration
        : BASELINE_DRAG_INTERACTION_PROFILE.correction.minimumDurationMs,
      maximumDurationMs: Number.isFinite(correctionDuration)
        ? correctionDuration
        : BASELINE_DRAG_INTERACTION_PROFILE.correction.maximumDurationMs,
    },
  },
  feedback: { notify: (feedback) => dragEvents.push(feedback) },
  async onDrop(intent, { signal }) {
    if (!(await waitForDropDelay(signal)) || signal.aborted || rejectDrop) return false;
    const current = session.cards[intent.cardId];
    if (!current) return false;
    lastDrop = intent;
    drops.push(intent);
    const nextZ =
      Math.max(
        -1,
        ...Object.values(session.cards)
          .filter(({ placement }) => placement.containerId === intent.containerId)
          .map(({ placement }) => placement.z),
      ) + 1;
    session = {
      ...session,
      cards: {
        ...session.cards,
        [intent.cardId]: {
          ...current,
          rotation: intent.rotation ?? current.rotation,
          placement: {
            containerId: intent.containerId,
            x: intent.x,
            y: intent.y,
            z: nextZ,
          },
        },
      },
    };
    render();
    return true;
  },
});

declare global {
  interface Window {
    rendererFixture: Readonly<{
      update(): void;
      cancelDrag(): void;
      disposeController(): void;
      dispose(): void;
      readonly controllerActive: boolean;
      readonly dragEvents: readonly DragFeedback[];
      readonly lastDrop: DropIntent | null;
      readonly drops: readonly DropIntent[];
    }>;
  }
}

window.rendererFixture = {
  get controllerActive() {
    return controller.active;
  },
  get dragEvents() {
    return dragEvents;
  },
  get lastDrop() {
    return lastDrop;
  },
  get drops() {
    return drops;
  },
  update() {
    session = {
      ...session,
      phase: "errors_visible",
      cards: {
        ...session.cards,
        fixture_card_0: placement(0, "food"),
        fixture_card_1: placement(1, "not_food"),
      },
      feedback: { fixture_card_1: "incorrect" },
    };
    render();
  },
  cancelDrag() {
    controller.cancel();
  },
  disposeController() {
    controller.dispose();
  },
  dispose() {
    controller.dispose();
    renderer.dispose();
  },
};
