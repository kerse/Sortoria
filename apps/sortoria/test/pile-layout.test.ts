import { describe, expect, it } from "vitest";
import { createSession } from "@sortoria/game-core";
import { createPileLayout } from "../src/app/debug-levels/pile-layout.js";
import { TOKEN_LEVELS } from "../src/app/debug-levels/token-catalog.js";

describe("loose piles", () => {
  const level = TOKEN_LEVELS[1];
  if (!level) throw new Error("Missing dense level");
  it("is reproducible for a deal seed and keeps independent, overlapping poses", () => {
    const source = createSession(level, 73);
    const first = createPileLayout(source);
    expect(first).toEqual(createPileLayout(createSession(level, 73)));
    expect(first).not.toEqual(createPileLayout(createSession(level, 74)));
    const poses = Object.values(first.cards);
    expect(poses).toHaveLength(42);
    expect(new Set(poses.map(({ placement }) => `${placement.x}:${placement.y}`)).size).toBe(42);
    expect(
      poses.every(
        ({ placement }) =>
          placement.x >= 700 && placement.x <= 9300 && placement.y >= 700 && placement.y <= 9300,
      ),
    ).toBe(true);
    expect(
      poses.some((pose, index) =>
        poses
          .slice(index + 1)
          .some(
            (other) =>
              Math.hypot(
                pose.placement.x - other.placement.x,
                pose.placement.y - other.placement.y,
              ) < 400,
          ),
      ),
    ).toBe(true);
    for (const [id, state] of Object.entries(first.cards)) {
      expect(state.rotation).toBe(source.cards[id]?.rotation);
      expect(state.placement.z).toBe(source.cards[id]?.placement.z);
    }
  });
});
