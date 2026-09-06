// Short, quiet procedural paper contacts; no network or external media assets.
let sources: Readonly<Record<string, string>> | undefined;

function paperContact(duration: number, frequency: number, gain: number): string {
  const sampleRate = 22_050;
  const count = Math.round(duration * sampleRate);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  const label = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index++)
      bytes[offset + index] = value.charCodeAt(index);
  };
  label(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, count * 2, true);
  let seed = 17;
  let noise = 0;
  for (let index = 0; index < count; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise = noise * 0.55 + ((seed / 0xffffffff) * 2 - 1) * 0.45;
    const time = index / sampleRate;
    const envelope = Math.min(1, time / 0.002) * (1 - index / count) ** 3;
    const value = (noise * 0.7 + Math.sin(2 * Math.PI * frequency * time) * 0.3) * envelope * gain;
    view.setInt16(44 + index * 2, Math.round(value * 32767), true);
  }
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

export function cardAudioSources(): Readonly<Record<string, string>> {
  sources ??= Object.freeze({
    card_lift: paperContact(0.026, 700, 0.12),
    card_drop: paperContact(0.055, 180, 0.4),
    card_return: paperContact(0.04, 260, 0.15),
  });
  return sources;
}
