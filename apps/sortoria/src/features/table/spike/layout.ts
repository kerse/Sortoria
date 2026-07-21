export type SpikeCardLayout = Readonly<{
  id: string;
  x: number;
  y: number;
  rotation: number;
  z: number;
}>;

export function createWorstCaseLayout(count = 18): readonly SpikeCardLayout[] {
  if (!Number.isInteger(count) || count < 1 || count > 18)
    throw new RangeError("spike requires 1–18 cards");
  return Array.from({ length: count }, (_, index) => ({
    id: `spike_card_${index}`,
    x: 800 + (index % 6) * 620,
    y: 900 + Math.floor(index / 6) * 1150,
    rotation: (index % 7) - 3,
    z: index,
  }));
}
