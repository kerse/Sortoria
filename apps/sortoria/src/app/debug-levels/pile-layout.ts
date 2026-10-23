import type { SessionState } from "@sortoria/game-core";

const bounded = (value: number) => Math.round(Math.max(700, Math.min(9300, value)));

/** Deal loose batches from the session's seeded randomness; overlap and buried pieces are intentional. */
export function createPileLayout(session: SessionState): SessionState {
  const entries = Object.entries(session.cards);
  const groups = Math.min(entries.length, entries.length > 12 ? 3 : 2);
  const anchors = entries.slice(0, groups).map(([, state]) => ({
    x: 1800 + state.placement.x * 0.64,
    y: 1900 + state.placement.y * 0.58,
  }));
  return {
    ...session,
    cards: Object.fromEntries(
      entries.map(([id, state], index) => {
        const anchor = anchors[index % groups] ?? { x: 5000, y: 5000 };
        const loose = entries.length > 12 && index % 5 === 0;
        return [
          id,
          {
            ...state,
            placement: {
              ...state.placement,
              x: bounded(
                loose
                  ? 800 + state.placement.x * 0.84
                  : anchor.x + (state.placement.x - 5000) * 0.18,
              ),
              y: bounded(
                loose
                  ? 1000 + state.placement.y * 0.8
                  : anchor.y + (state.placement.y - 5000) * 0.18,
              ),
            },
          },
        ];
      }),
    ),
  };
}
