import {
  PRODUCTION_CARD_INTERACTION_PROFILE,
  QA_THUMB_FLICK_INERTIA_PROFILE,
  type CardInteractionProfile,
  type CardInteractionProfileRuntime,
} from "./card-interaction-profile.js";
import "./card-interaction-qa.css";

type RenderBinding = Readonly<{ render(profile: CardInteractionProfile): void }>;

export function mountCardInteractionQaPanel(
  document: Document,
  runtime: CardInteractionProfileRuntime,
): () => void {
  const details = document.createElement("details");
  details.className = "card-interaction-qa";
  details.dataset.testid = "card-interaction-qa";
  const summary = document.createElement("summary");
  summary.textContent = "Card interaction QA";
  const section = document.createElement("section");
  section.setAttribute("aria-label", "Card interaction QA controls");
  const intro = document.createElement("p");
  intro.textContent = "QA-only values. * differs from the production baseline.";
  section.append(intro);
  const bindings: RenderBinding[] = [];

  const row = (labelText: string): { label: HTMLLabelElement; control: HTMLSpanElement } => {
    const label = document.createElement("label");
    label.className = "card-interaction-qa__row";
    const name = document.createElement("span");
    name.className = "card-interaction-qa__label";
    name.textContent = labelText;
    const control = document.createElement("span");
    control.className = "card-interaction-qa__control";
    label.append(name, control);
    section.append(label);
    return { label, control };
  };

  const numeric = (
    labelText: string,
    unit: string,
    read: (profile: CardInteractionProfile) => number,
    write: (profile: CardInteractionProfile, value: number) => CardInteractionProfile,
    limits: Readonly<{ min: number; max: number; step: number }>,
  ): void => {
    const target = row(labelText);
    target.label.classList.add("card-interaction-qa__row--numeric");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = String(limits.min);
    slider.max = String(limits.max);
    slider.step = String(limits.step);
    slider.setAttribute("aria-label", `${labelText} slider`);
    const exact = document.createElement("input");
    exact.type = "number";
    exact.min = String(limits.min);
    exact.max = String(limits.max);
    exact.step = String(limits.step);
    exact.setAttribute("aria-label", `${labelText} exact value`);
    const commit = (input: HTMLInputElement): void => {
      if (!Number.isFinite(input.valueAsNumber)) return;
      const value = Math.min(limits.max, Math.max(limits.min, input.valueAsNumber));
      runtime.update(write(runtime.current(), value));
    };
    slider.addEventListener("input", () => commit(slider));
    exact.addEventListener("change", () => commit(exact));
    const unitLabel = document.createElement("span");
    unitLabel.className = "card-interaction-qa__unit";
    unitLabel.textContent = unit;
    target.control.append(slider, exact, unitLabel);
    const baseline = read(PRODUCTION_CARD_INTERACTION_PROFILE);
    bindings.push({
      render(profile) {
        const value = read(profile);
        slider.value = String(value);
        exact.value = String(value);
        target.label.dataset.experimental = value === baseline ? "false" : "true";
      },
    });
  };

  const choice = <T extends string>(
    labelText: string,
    values: readonly T[],
    read: (profile: CardInteractionProfile) => T,
    write: (profile: CardInteractionProfile, value: T) => CardInteractionProfile,
  ): void => {
    const target = row(labelText);
    const select = document.createElement("select");
    for (const value of values) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.append(option);
    }
    select.addEventListener("change", () =>
      runtime.update(write(runtime.current(), select.value as T)),
    );
    target.control.append(select);
    const baseline = read(PRODUCTION_CARD_INTERACTION_PROFILE);
    bindings.push({
      render(profile) {
        const value = read(profile);
        select.value = value;
        target.label.dataset.experimental = value === baseline ? "false" : "true";
      },
    });
  };

  const toggle = (
    labelText: string,
    read: (profile: CardInteractionProfile) => boolean,
    write: (profile: CardInteractionProfile, value: boolean) => CardInteractionProfile,
  ): void => {
    const target = row(labelText);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.addEventListener("change", () => runtime.update(write(runtime.current(), input.checked)));
    target.control.append(input);
    const baseline = read(PRODUCTION_CARD_INTERACTION_PROFILE);
    bindings.push({
      render(profile) {
        const value = read(profile);
        input.checked = value;
        target.label.dataset.experimental = value === baseline ? "false" : "true";
      },
    });
  };

  const activation = (pointer: "touch" | "mouse" | "pen", label: string): void =>
    numeric(
      `Activation distance: ${label}`,
      "CSS px",
      (profile) => profile.drag.activationDistance[pointer],
      (profile, value) => ({
        ...profile,
        drag: {
          ...profile.drag,
          activationDistance: { ...profile.drag.activationDistance, [pointer]: value },
        },
      }),
      { min: 0, max: 32, step: 1 },
    );
  activation("touch", "touch");
  activation("mouse", "mouse");
  activation("pen", "stylus");
  choice(
    "Follow mode",
    ["direct", "smoothed"] as const,
    (profile) => profile.drag.followMode,
    (profile, followMode) => ({ ...profile, drag: { ...profile.drag, followMode } }),
  );
  toggle(
    "Inertia enabled",
    (profile) => profile.drag.inertia.enabled,
    (profile, enabled) => ({
      ...profile,
      drag: { ...profile.drag, inertia: { ...profile.drag.inertia, enabled } },
    }),
  );
  choice(
    "World boundary mode",
    ["return", "bounce"] as const,
    (profile) => profile.drag.boundaryMode ?? "return",
    (profile, boundaryMode) => ({ ...profile, drag: { ...profile.drag, boundaryMode } }),
  );
  const inertiaNumber = (
    label: string,
    key:
      | "sampleWindowMs"
      | "minimumReleaseVelocity"
      | "maximumReleaseVelocity"
      | "airDragPerSecond"
      | "minimumFlightDurationMs"
      | "maximumFlightDurationMs"
      | "maximumFlightDistance",
    unit: string,
    limits: Readonly<{ min: number; max: number; step: number }>,
  ): void =>
    numeric(
      label,
      unit,
      (profile) => profile.drag.inertia[key],
      (profile, value) => ({
        ...profile,
        drag: {
          ...profile.drag,
          inertia: {
            ...profile.drag.inertia,
            [key]: value,
            ...(key === "minimumFlightDurationMs" &&
            value > profile.drag.inertia.maximumFlightDurationMs
              ? { maximumFlightDurationMs: value }
              : {}),
            ...(key === "maximumFlightDurationMs" &&
            value < profile.drag.inertia.minimumFlightDurationMs
              ? { minimumFlightDurationMs: value }
              : {}),
          },
        },
      }),
      limits,
    );
  inertiaNumber("Velocity sample window", "sampleWindowMs", "ms", {
    min: 10,
    max: 250,
    step: 5,
  });
  inertiaNumber("Minimum release velocity", "minimumReleaseVelocity", "px/ms", {
    min: 0,
    max: 5,
    step: 0.05,
  });
  inertiaNumber("Maximum release velocity", "maximumReleaseVelocity", "px/ms", {
    min: 0.1,
    max: 10,
    step: 0.1,
  });
  inertiaNumber("Air drag", "airDragPerSecond", "1/s", {
    min: 0,
    max: 20,
    step: 0.1,
  });
  inertiaNumber("Minimum flight duration", "minimumFlightDurationMs", "ms", {
    min: 0,
    max: 1000,
    step: 10,
  });
  inertiaNumber("Maximum flight duration", "maximumFlightDurationMs", "ms", {
    min: 0,
    max: 1200,
    step: 10,
  });
  inertiaNumber("Maximum flight distance", "maximumFlightDistance", "CSS px", {
    min: 0,
    max: 800,
    step: 10,
  });
  const materialNumber = (
    label: string,
    key: keyof CardInteractionProfile["drag"]["material"],
    unit: string,
    limits: Readonly<{ min: number; max: number; step: number }>,
  ): void =>
    numeric(
      label,
      unit,
      (profile) => profile.drag.material[key],
      (profile, value) => ({
        ...profile,
        drag: { ...profile.drag, material: { ...profile.drag.material, [key]: value } },
      }),
      limits,
    );
  materialNumber("Lift scale", "liftScale", "ratio", { min: 0, max: 0.2, step: 0.005 });
  materialNumber("Rotation: careful placement", "placementRotationJitterDegrees", "deg", {
    min: 0,
    max: 5,
    step: 0.05,
  });
  materialNumber("Rotation: fast throw", "throwRotationJitterDegrees", "deg", {
    min: 0,
    max: 10,
    step: 0.1,
  });
  materialNumber("Velocity transfer to table", "surfaceVelocityTransfer", "ratio", {
    min: 0,
    max: 1,
    step: 0.01,
  });
  materialNumber("Surface friction", "surfaceFriction", "px/ms²", {
    min: 0,
    max: 0.02,
    step: 0.0005,
  });
  materialNumber("Maximum surface slide", "maximumSlideDistance", "CSS px", {
    min: 0,
    max: 300,
    step: 5,
  });
  materialNumber("Maximum slide duration", "maximumSlideDurationMs", "ms", {
    min: 0,
    max: 1000,
    step: 10,
  });
  numeric(
    "Landing hold",
    "ms",
    (profile) => profile.drag.correction.landingHoldMs,
    (profile, landingHoldMs) => ({
      ...profile,
      drag: {
        ...profile.drag,
        correction: { ...profile.drag.correction, landingHoldMs },
      },
    }),
    { min: 0, max: 500, step: 10 },
  );
  const correctionNumber = (
    label: string,
    key: "speed" | "minimumDurationMs" | "maximumDurationMs",
    unit: string,
    limits: Readonly<{ min: number; max: number; step: number }>,
  ): void =>
    numeric(
      label,
      unit,
      (profile) => profile.drag.correction[key],
      (profile, value) => ({
        ...profile,
        drag: {
          ...profile.drag,
          correction: {
            ...profile.drag.correction,
            [key]: value,
            ...(key === "minimumDurationMs" && value > profile.drag.correction.maximumDurationMs
              ? { maximumDurationMs: value }
              : {}),
            ...(key === "maximumDurationMs" && value < profile.drag.correction.minimumDurationMs
              ? { minimumDurationMs: value }
              : {}),
          },
        },
      }),
      limits,
    );
  correctionNumber("Correction slide speed", "speed", "px/ms", {
    min: 0.1,
    max: 5,
    step: 0.05,
  });
  correctionNumber("Minimum correction duration", "minimumDurationMs", "ms", {
    min: 0,
    max: 1000,
    step: 10,
  });
  correctionNumber("Maximum correction duration", "maximumDurationMs", "ms", {
    min: 0,
    max: 1500,
    step: 10,
  });
  choice(
    "Lift haptic",
    ["off", "selection", "light"] as const,
    (profile) => profile.haptics.lift,
    (profile, lift) => ({ ...profile, haptics: { ...profile.haptics, lift } }),
  );
  choice(
    "Drop-target haptic",
    ["off", "selection"] as const,
    (profile) => profile.haptics.dropTarget,
    (profile, dropTarget) => ({ ...profile, haptics: { ...profile.haptics, dropTarget } }),
  );
  choice(
    "Drop haptic",
    ["off", "selection", "light", "medium"] as const,
    (profile) => profile.haptics.drop,
    (profile, drop) => ({ ...profile, haptics: { ...profile.haptics, drop } }),
  );
  numeric(
    "Haptic cooldown",
    "ms",
    (profile) => profile.haptics.cooldownMs,
    (profile, cooldownMs) => ({
      ...profile,
      haptics: { ...profile.haptics, cooldownMs },
    }),
    { min: 0, max: 2000, step: 10 },
  );

  const actions = document.createElement("div");
  actions.className = "card-interaction-qa__actions";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset to baseline";
  reset.addEventListener("click", () => runtime.reset());
  const thumbFlick = document.createElement("button");
  thumbFlick.type = "button";
  thumbFlick.textContent = "Thumb flick preset";
  thumbFlick.addEventListener("click", () => {
    const profile = runtime.current();
    runtime.update({
      ...profile,
      drag: { ...profile.drag, inertia: QA_THUMB_FLICK_INERTIA_PROFILE },
    });
  });
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Copy JSON";
  const output = document.createElement("textarea");
  output.readOnly = true;
  output.rows = 5;
  output.setAttribute("aria-label", "Exported card interaction profile JSON");
  copy.addEventListener("click", async () => {
    output.value = runtime.exportJson();
    try {
      await document.defaultView?.navigator.clipboard?.writeText(output.value);
      copy.textContent = "Copied";
    } catch {
      output.focus();
      output.select();
      copy.textContent = "Select JSON below";
    }
  });
  actions.append(reset, thumbFlick, copy);
  section.append(actions, output);
  details.append(summary, section);
  document.body.append(details);

  const render = (profile: CardInteractionProfile): void => {
    for (const binding of bindings) binding.render(profile);
    output.value = runtime.exportJson();
    if (copy.textContent !== "Copy JSON") copy.textContent = "Copy JSON";
  };
  render(runtime.current());
  const unsubscribe = runtime.subscribe(render);
  return () => {
    unsubscribe();
    details.remove();
  };
}
