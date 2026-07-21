import type { AudioPort, HapticsPort, TelemetryPort } from "../ports/index.js";

const success = Promise.resolve({ ok: true, value: undefined } as const);

export const noOpAudioPort: AudioPort = {
  play: () => success,
  stopAll: () => undefined,
};

export const noOpHapticsPort: HapticsPort = {
  pulse: () => success,
};

export const noOpTelemetryPort: TelemetryPort = {
  record: () => undefined,
  flush: () => success,
};
