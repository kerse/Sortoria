import { describe, expect, it } from "vitest";
import {
  createCardInteractionProfileRuntime,
  PRODUCTION_CARD_INTERACTION_PROFILE,
  QA_CARD_INTERACTION_PROFILE,
  QA_THUMB_FLICK_INERTIA_PROFILE,
} from "../src/app/card-interaction-profile.js";

function memoryStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial) values.set("qa", initial);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

describe("card interaction QA profile", () => {
  it("persists boundary mode and reads older profiles as return mode", () => {
    const storage = memoryStorage();
    const runtime = createCardInteractionProfileRuntime(storage, "qa");
    runtime.update({
      ...runtime.current(),
      drag: { ...runtime.current().drag, boundaryMode: "bounce" },
    });
    expect(createCardInteractionProfileRuntime(storage, "qa").current().drag.boundaryMode).toBe(
      "bounce",
    );
    const legacy = JSON.parse(runtime.exportJson());
    delete legacy.drag.boundaryMode;
    expect(
      createCardInteractionProfileRuntime(memoryStorage(JSON.stringify(legacy)), "qa").current()
        .drag.boundaryMode,
    ).toBe("return");
    runtime.reset();
    expect(runtime.current().drag.boundaryMode).toBe("return");
  });

  it("persists independently, exports one JSON line and resets to production baseline", () => {
    const storage = memoryStorage();
    const runtime = createCardInteractionProfileRuntime(storage, "qa");
    runtime.update({
      ...runtime.current(),
      drag: {
        ...runtime.current().drag,
        activationDistance: { ...runtime.current().drag.activationDistance, touch: 2 },
      },
    });
    expect(runtime.exportJson()).not.toContain("\n");
    expect(
      createCardInteractionProfileRuntime(storage, "qa").current().drag.activationDistance.touch,
    ).toBe(2);
    runtime.reset();
    expect(runtime.current()).toEqual(PRODUCTION_CARD_INTERACTION_PROFILE);
    expect(storage.getItem("qa")).toBeNull();
  });

  it("falls back safely for corrupt and out-of-range documents", () => {
    expect(createCardInteractionProfileRuntime(memoryStorage("{"), "qa").current()).toEqual(
      PRODUCTION_CARD_INTERACTION_PROFILE,
    );
    const runtime = createCardInteractionProfileRuntime(memoryStorage(), "qa");
    expect(() =>
      runtime.update({
        ...runtime.current(),
        drag: {
          ...runtime.current().drag,
          activationDistance: { ...runtime.current().drag.activationDistance, touch: 1000 },
        },
      }),
    ).toThrow(RangeError);
  });

  it("keeps the unapproved inertia candidate in QA only", () => {
    expect(PRODUCTION_CARD_INTERACTION_PROFILE.drag.inertia.enabled).toBe(false);
    const runtime = createCardInteractionProfileRuntime(
      memoryStorage(),
      "qa",
      QA_CARD_INTERACTION_PROFILE,
    );
    expect(runtime.current().drag.inertia.enabled).toBe(true);
    runtime.update({
      ...runtime.current(),
      drag: {
        ...runtime.current().drag,
        inertia: { ...runtime.current().drag.inertia, enabled: false },
      },
    });
    runtime.reset();
    expect(runtime.current()).toEqual(QA_CARD_INTERACTION_PROFILE);
  });

  it("provides a bounded bottom-to-top thumb flick preset", () => {
    expect(QA_THUMB_FLICK_INERTIA_PROFILE).toEqual({
      enabled: true,
      sampleWindowMs: 90,
      minimumReleaseVelocity: 0.16,
      maximumReleaseVelocity: 7,
      airDragPerSecond: 2,
      minimumFlightDurationMs: 200,
      maximumFlightDurationMs: 440,
      maximumFlightDistance: 800,
    });
  });
});

it("persists an explicitly disabled rotation option", () => {
  const storage = memoryStorage();
  const runtime = createCardInteractionProfileRuntime(storage, "qa");
  runtime.update({
    ...runtime.current(),
    drag: { ...runtime.current().drag, rotationEnabled: false },
  });
  expect(createCardInteractionProfileRuntime(storage, "qa").current().drag.rotationEnabled).toBe(
    false,
  );
});

it("saves automatic straightening independently of rotation", () => {
  const storage = memoryStorage();
  const runtime = createCardInteractionProfileRuntime(storage, "qa");
  runtime.update({
    ...runtime.current(),
    drag: { ...runtime.current().drag, rotationEnabled: true, rotationReturnEnabled: false },
  });
  const drag = createCardInteractionProfileRuntime(storage, "qa").current().drag;
  expect(drag.rotationEnabled).toBe(true);
  expect(drag.rotationReturnEnabled).toBe(false);
});
