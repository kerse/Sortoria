import {
  BASELINE_CARD_HAPTIC_PROFILE,
  type CardHapticProfile,
} from "../features/feedback/index.js";
import {
  BASELINE_DRAG_INTERACTION_PROFILE,
  type DragInteractionProfile,
} from "../features/table/input/index.js";

export type CardInteractionProfile = Readonly<{
  schemaVersion: 1;
  drag: DragInteractionProfile;
  haptics: CardHapticProfile;
}>;

export const PRODUCTION_CARD_INTERACTION_PROFILE: CardInteractionProfile = Object.freeze({
  schemaVersion: 1,
  drag: Object.freeze({
    ...BASELINE_DRAG_INTERACTION_PROFILE,
    inertia: Object.freeze({ ...BASELINE_DRAG_INTERACTION_PROFILE.inertia, enabled: false }),
  }),
  haptics: BASELINE_CARD_HAPTIC_PROFILE,
});

export const QA_CARD_INTERACTION_PROFILE: CardInteractionProfile = Object.freeze({
  schemaVersion: 1,
  drag: BASELINE_DRAG_INTERACTION_PROFILE,
  haptics: BASELINE_CARD_HAPTIC_PROFILE,
});

export const QA_THUMB_FLICK_INERTIA_PROFILE: DragInteractionProfile["inertia"] = Object.freeze({
  enabled: true,
  sampleWindowMs: 90,
  minimumReleaseVelocity: 0.2,
  distanceGainMs: 280,
  maximumDistance: 420,
  maximumDurationMs: 300,
  affectsTarget: true,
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
      inertia?: Record<string, unknown>;
      correction?: Record<string, unknown>;
    };
    haptics?: Record<string, unknown>;
  };
  const activation = candidate.drag?.activationDistance;
  const inertia = candidate.drag?.inertia;
  const correction = candidate.drag?.correction;
  const haptics = candidate.haptics;
  if (
    candidate.schemaVersion !== 1 ||
    !activation ||
    !inertia ||
    !correction ||
    !haptics ||
    !numberIn(activation.touch, 0, 32) ||
    !numberIn(activation.mouse, 0, 32) ||
    !numberIn(activation.pen, 0, 32) ||
    (candidate.drag?.followMode !== "direct" && candidate.drag?.followMode !== "smoothed") ||
    typeof inertia.enabled !== "boolean" ||
    !numberIn(inertia.sampleWindowMs, 10, 250) ||
    !numberIn(inertia.minimumReleaseVelocity, 0, 5) ||
    !numberIn(inertia.distanceGainMs, 0, 500) ||
    !numberIn(inertia.maximumDistance, 0, 500) ||
    !numberIn(inertia.maximumDurationMs, 0, 1000) ||
    typeof inertia.affectsTarget !== "boolean" ||
    !numberIn(correction.landingDistance, 0, 80) ||
    !numberIn(correction.landingDurationMs, 0, 500) ||
    !numberIn(correction.landingHoldMs, 0, 500) ||
    !numberIn(correction.durationMs, 0, 800) ||
    !["off", "selection", "light"].includes(String(haptics.lift)) ||
    !["off", "selection"].includes(String(haptics.dropTarget)) ||
    !["off", "selection", "light", "medium"].includes(String(haptics.drop)) ||
    !numberIn(haptics.cooldownMs, 0, 2000)
  )
    return null;
  return {
    schemaVersion: 1,
    drag: {
      activationDistance: {
        touch: activation.touch,
        mouse: activation.mouse,
        pen: activation.pen,
      },
      followMode: candidate.drag.followMode,
      inertia: {
        enabled: inertia.enabled,
        sampleWindowMs: inertia.sampleWindowMs,
        minimumReleaseVelocity: inertia.minimumReleaseVelocity,
        distanceGainMs: inertia.distanceGainMs,
        maximumDistance: inertia.maximumDistance,
        maximumDurationMs: inertia.maximumDurationMs,
        affectsTarget: inertia.affectsTarget,
      },
      correction: {
        landingDistance: correction.landingDistance,
        landingDurationMs: correction.landingDurationMs,
        landingHoldMs: correction.landingHoldMs,
        durationMs: correction.durationMs,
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
  key = "sortoria.qa.card-interaction.v1",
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
