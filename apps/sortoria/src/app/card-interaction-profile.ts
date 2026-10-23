import {
  BASELINE_CARD_HAPTIC_PROFILE,
  type CardHapticProfile,
} from "../features/feedback/index.js";
import {
  BASELINE_DRAG_INTERACTION_PROFILE,
  type DragInteractionProfile,
} from "../features/table/input/index.js";

export type CardInteractionProfile = Readonly<{
  schemaVersion: 5;
  drag: DragInteractionProfile;
  haptics: CardHapticProfile;
}>;

export const PRODUCTION_CARD_INTERACTION_PROFILE: CardInteractionProfile = Object.freeze({
  schemaVersion: 5,
  drag: Object.freeze({
    ...BASELINE_DRAG_INTERACTION_PROFILE,
    inertia: Object.freeze({ ...BASELINE_DRAG_INTERACTION_PROFILE.inertia, enabled: false }),
  }),
  haptics: BASELINE_CARD_HAPTIC_PROFILE,
});

export const QA_CARD_INTERACTION_PROFILE: CardInteractionProfile = Object.freeze({
  schemaVersion: 5,
  drag: BASELINE_DRAG_INTERACTION_PROFILE,
  haptics: BASELINE_CARD_HAPTIC_PROFILE,
});

export const QA_THUMB_FLICK_INERTIA_PROFILE: DragInteractionProfile["inertia"] = Object.freeze({
  enabled: true,
  sampleWindowMs: 90,
  minimumReleaseVelocity: 0.16,
  maximumReleaseVelocity: 7,
  airDragPerSecond: 2,
  minimumFlightDurationMs: 200,
  maximumFlightDurationMs: 440,
  maximumFlightDistance: 800,
});

export interface CardInteractionProfileRuntime {
  current(): CardInteractionProfile;
  update(profile: CardInteractionProfile): void;
  reset(): void;
  exportJson(): string;
  subscribe(listener: (profile: CardInteractionProfile) => void): () => void;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function numberIn(value: unknown, minimum: number, maximum: number): value is number {
  return (
    typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum
  );
}

function decodeProfile(value: unknown): CardInteractionProfile | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as {
    schemaVersion?: unknown;
    drag?: {
      activationDistance?: Record<string, unknown>;
      followMode?: unknown;
      boundaryMode?: unknown;
      rotationEnabled?: unknown;
      rotationReturnEnabled?: unknown;
      inertia?: Record<string, unknown>;
      material?: Record<string, unknown>;
      correction?: Record<string, unknown>;
    };
    haptics?: Record<string, unknown>;
  };
  const activation = candidate.drag?.activationDistance;
  const inertia = candidate.drag?.inertia;
  const correction = candidate.drag?.correction;
  const haptics = candidate.haptics;
  if (
    candidate.schemaVersion !== 5 ||
    !activation ||
    !inertia ||
    !correction ||
    !haptics ||
    !numberIn(activation.touch, 0, 32) ||
    !numberIn(activation.mouse, 0, 32) ||
    !numberIn(activation.pen, 0, 32) ||
    (candidate.drag?.followMode !== "direct" && candidate.drag?.followMode !== "smoothed") ||
    (candidate.drag?.boundaryMode !== undefined &&
      candidate.drag.boundaryMode !== "return" &&
      candidate.drag.boundaryMode !== "bounce") ||
    (candidate.drag?.rotationEnabled !== undefined &&
      typeof candidate.drag.rotationEnabled !== "boolean") ||
    (candidate.drag?.rotationReturnEnabled !== undefined &&
      typeof candidate.drag.rotationReturnEnabled !== "boolean") ||
    typeof inertia.enabled !== "boolean" ||
    !numberIn(inertia.sampleWindowMs, 10, 250) ||
    !numberIn(inertia.minimumReleaseVelocity, 0, 5) ||
    !numberIn(inertia.maximumReleaseVelocity, 0.1, 10) ||
    !numberIn(inertia.airDragPerSecond, 0, 20) ||
    !numberIn(inertia.minimumFlightDurationMs, 0, 1000) ||
    !numberIn(inertia.maximumFlightDurationMs, 0, 1200) ||
    inertia.maximumFlightDurationMs < inertia.minimumFlightDurationMs ||
    !numberIn(inertia.maximumFlightDistance, 0, 800) ||
    !candidate.drag?.material ||
    !numberIn(candidate.drag.material.liftScale, 0, 0.2) ||
    !numberIn(candidate.drag.material.placementRotationJitterDegrees, 0, 5) ||
    !numberIn(candidate.drag.material.throwRotationJitterDegrees, 0, 10) ||
    !numberIn(candidate.drag.material.surfaceVelocityTransfer, 0, 1) ||
    !numberIn(candidate.drag.material.surfaceFriction, 0, 0.02) ||
    !numberIn(candidate.drag.material.maximumSlideDistance, 0, 300) ||
    !numberIn(candidate.drag.material.maximumSlideDurationMs, 0, 1000) ||
    !numberIn(correction.landingHoldMs, 0, 500) ||
    !numberIn(correction.speed, 0.1, 5) ||
    !numberIn(correction.minimumDurationMs, 0, 1000) ||
    !numberIn(correction.maximumDurationMs, 0, 1500) ||
    correction.maximumDurationMs < correction.minimumDurationMs ||
    !["off", "selection", "light"].includes(String(haptics.lift)) ||
    !["off", "selection"].includes(String(haptics.dropTarget)) ||
    !["off", "selection", "light", "medium"].includes(String(haptics.drop)) ||
    !numberIn(haptics.cooldownMs, 0, 2000)
  )
    return null;
  return {
    schemaVersion: 5,
    drag: {
      activationDistance: {
        touch: activation.touch,
        mouse: activation.mouse,
        pen: activation.pen,
      },
      followMode: candidate.drag.followMode,
      boundaryMode: candidate.drag.boundaryMode === "bounce" ? "bounce" : "return",
      ...(typeof candidate.drag.rotationEnabled === "boolean"
        ? { rotationEnabled: candidate.drag.rotationEnabled }
        : {}),
      ...(typeof candidate.drag.rotationReturnEnabled === "boolean"
        ? { rotationReturnEnabled: candidate.drag.rotationReturnEnabled }
        : {}),
      inertia: {
        enabled: inertia.enabled,
        sampleWindowMs: inertia.sampleWindowMs,
        minimumReleaseVelocity: inertia.minimumReleaseVelocity,
        maximumReleaseVelocity: inertia.maximumReleaseVelocity,
        airDragPerSecond: inertia.airDragPerSecond,
        minimumFlightDurationMs: inertia.minimumFlightDurationMs,
        maximumFlightDurationMs: inertia.maximumFlightDurationMs,
        maximumFlightDistance: inertia.maximumFlightDistance,
      },
      material: {
        liftScale: candidate.drag.material.liftScale,
        placementRotationJitterDegrees: candidate.drag.material.placementRotationJitterDegrees,
        throwRotationJitterDegrees: candidate.drag.material.throwRotationJitterDegrees,
        surfaceVelocityTransfer: candidate.drag.material.surfaceVelocityTransfer,
        surfaceFriction: candidate.drag.material.surfaceFriction,
        maximumSlideDistance: candidate.drag.material.maximumSlideDistance,
        maximumSlideDurationMs: candidate.drag.material.maximumSlideDurationMs,
      },
      correction: {
        landingHoldMs: correction.landingHoldMs,
        speed: correction.speed,
        minimumDurationMs: correction.minimumDurationMs,
        maximumDurationMs: correction.maximumDurationMs,
      },
    },
    haptics: {
      lift: haptics.lift as CardHapticProfile["lift"],
      dropTarget: haptics.dropTarget as CardHapticProfile["dropTarget"],
      drop: haptics.drop as CardHapticProfile["drop"],
      cooldownMs: haptics.cooldownMs,
    },
  };
}

function cloneProfile(source: CardInteractionProfile): CardInteractionProfile {
  return decodeProfile(JSON.parse(JSON.stringify(source))) ?? source;
}

export function createCardInteractionProfileRuntime(
  storage?: StorageLike,
  key = "sortoria.qa.card-interaction.v5",
  baseline: CardInteractionProfile = PRODUCTION_CARD_INTERACTION_PROFILE,
): CardInteractionProfileRuntime {
  const resetProfile = cloneProfile(baseline);
  let profile = cloneProfile(resetProfile);
  if (storage) {
    try {
      const raw = storage.getItem(key);
      if (raw) profile = decodeProfile(JSON.parse(raw)) ?? profile;
    } catch {
      // A corrupt or unavailable QA profile must never block gameplay startup.
    }
  }
  const listeners = new Set<(profile: CardInteractionProfile) => void>();
  const publish = (): void => {
    for (const listener of listeners) listener(profile);
  };
  const save = (): void => {
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify(profile));
    } catch {
      // QA persistence is optional and gameplay remains live without it.
    }
  };
  return {
    current: () => profile,
    update(next) {
      const decoded = decodeProfile(next);
      if (!decoded) throw new RangeError("Invalid card interaction profile");
      profile = decoded;
      save();
      publish();
    },
    reset() {
      profile = cloneProfile(resetProfile);
      if (storage) {
        try {
          storage.removeItem(key);
        } catch {
          // The in-memory reset still succeeds when storage is unavailable.
        }
      }
      publish();
    },
    exportJson: () => JSON.stringify(profile),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
